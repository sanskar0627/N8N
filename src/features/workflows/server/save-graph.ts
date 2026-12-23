import { isDeepStrictEqual } from "node:util";
import { TRPCError } from "@trpc/server";
import {
  collectNodeCredentialRefs,
  findInvalidNodeCredentialRef,
} from "@/features/credentials/lib/ai-credentials";
import { persistNodeSecret } from "@/features/credentials/lib/node-secret";
import { reloadSchedules } from "@/features/triggers/lib/scheduler";
import { isActiveSchedule } from "@/features/triggers/lib/server-fields";
import { isTimedTrigger } from "@/features/triggers/lib/timed-triggers";
import {
  assertScheduleLimit,
  type ScheduleLimit,
} from "@/features/triggers/server/schedule-limit";
import { releaseTelegramTriggers } from "@/features/triggers/server/telegram-connection";
import type { Prisma } from "@/generated/prisma/client";
import type { CredentialType, NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import {
  cleanEdges,
  type EdgesInput,
  findGraphProblem,
  mergeStoredNodeData,
  type NodesInput,
} from "./graph";
import { lockWorkflow, WORKFLOW_NOT_FOUND } from "./lock-workflow";

export { lockWorkflow, WORKFLOW_NOT_FOUND };

type GraphInput = {
  workflowId: string;
  userId: string;
  nodes: NodesInput;
  edges: EdgesInput;
  getScheduleLimit?: ScheduleLimit;
};

type StoredTrigger = {
  id: string;
  type: string;
  workflowId: string;
  data: unknown;
};

type StoredGraph = {
  nodes: Array<{ id: string; type: string; position: unknown; data: unknown }>;
  connections: Array<{ id: string } & ConnectionKey>;
  credentials: Array<{ id: string; type: CredentialType }>;
  taken: boolean;
};

type ConnectionKey = {
  fromNodeId: string;
  toNodeId: string;
  fromOutput: string;
  toInput: string;
};

const lockAndTouch = async (
  tx: Prisma.TransactionClient,
  workflowId: string,
  userId: string,
) => {
  const [workflow] = await tx.workflow.updateManyAndReturn({
    where: { id: workflowId, userId },
    data: { updatedAt: new Date() },
  });
  if (!workflow) {
    throw new TRPCError({ code: "NOT_FOUND", message: WORKFLOW_NOT_FOUND });
  }
  return workflow;
};

const readStoredGraph = async (
  tx: Prisma.TransactionClient,
  {
    workflowId,
    userId,
    nodeIds,
    credentialIds,
  }: {
    workflowId: string;
    userId: string;
    nodeIds: string[];
    credentialIds: string[];
  },
) => {
  const [stored] = await tx.$queryRaw<StoredGraph[]>`
    SELECT
      (
        SELECT COALESCE(json_agg(json_build_object(
          'id', "id", 'type', "type", 'position', "position", 'data', "data"
        )), '[]')
        FROM "Node" WHERE "workflowId" = ${workflowId}
      ) AS "nodes",
      (
        SELECT COALESCE(json_agg(json_build_object(
          'id', "id", 'fromNodeId', "fromNodeId", 'toNodeId', "toNodeId",
          'fromOutput', "fromOutput", 'toInput', "toInput"
        )), '[]')
        FROM "Connection" WHERE "workflowId" = ${workflowId}
      ) AS "connections",
      (
        SELECT COALESCE(json_agg(json_build_object('id', "id", 'type', "type")), '[]')
        FROM "Credential"
        WHERE "userId" = ${userId} AND "id" = ANY(${credentialIds}::text[])
      ) AS "credentials",
      EXISTS (
        SELECT 1 FROM "Node"
        WHERE "id" = ANY(${nodeIds}::text[]) AND "workflowId" <> ${workflowId}
      ) AS "taken"
  `;
  return stored;
};

const getConnectionKey = ({
  fromNodeId,
  toNodeId,
  fromOutput,
  toInput,
}: ConnectionKey) =>
  JSON.stringify([fromNodeId, toNodeId, fromOutput, toInput]);

export const writeWorkflowGraph = async (
  tx: Prisma.TransactionClient,
  { workflowId, userId, nodes, edges, getScheduleLimit }: GraphInput,
  onRemoved?: (removed: StoredTrigger[]) => void,
) => {
  const problem = findGraphProblem(nodes);
  if (problem) {
    throw new TRPCError({ code: "BAD_REQUEST", message: problem });
  }

  const connections = cleanEdges(nodes, edges);
  const credentialRefs = collectNodeCredentialRefs(nodes);
  const workflow = await lockAndTouch(tx, workflowId, userId);
  const stored = await readStoredGraph(tx, {
    workflowId,
    userId,
    nodeIds: nodes.map(({ id }) => id),
    credentialIds: credentialRefs.map(({ credentialId }) => credentialId),
  });

  const invalid = findInvalidNodeCredentialRef(
    credentialRefs,
    stored.credentials,
  );
  if (invalid) {
    throw new TRPCError({ code: "BAD_REQUEST", message: invalid });
  }
  if (stored.taken) {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "Some steps already belong to another workflow. Reload the page and add them again.",
    });
  }

  const storedNodes = new Map(stored.nodes.map((node) => [node.id, node]));
  const records = nodes.map((node) => {
    const type = node.type as NodeType;
    return {
      id: node.id,
      workflowId,
      name: type,
      type,
      position: { x: node.position.x, y: node.position.y },
      data: JSON.parse(
        JSON.stringify(
          mergeStoredNodeData(
            { type, data: node.data },
            storedNodes.get(node.id),
            persistNodeSecret,
          ),
        ),
      ) as Prisma.InputJsonObject,
    };
  });
  const typeById = new Map(records.map(({ id, type }) => [id, type]));
  onRemoved?.(
    stored.nodes
      .filter(({ id, type }) => typeById.get(id) !== type)
      .map(({ id, type, data }) => ({ id, type, data, workflowId })),
  );

  const removedIds = stored.nodes.flatMap(({ id }) =>
    typeById.has(id) ? [] : [id],
  );
  const created = records.filter(({ id }) => !storedNodes.has(id));
  const updated = records.filter(({ id, type, position, data }) => {
    const before = storedNodes.get(id);
    return (
      before &&
      !isDeepStrictEqual(
        [before.type, before.position, before.data],
        [type, position, data],
      )
    );
  });

  const wantedKeys = new Set(connections.map(getConnectionKey));
  const storedKeys = new Set(stored.connections.map(getConnectionKey));
  const unwantedConnections = stored.connections.filter(
    (connection) => !wantedKeys.has(getConnectionKey(connection)),
  );
  const newConnections = connections.filter(
    (connection) => !storedKeys.has(getConnectionKey(connection)),
  );

  if (unwantedConnections.length > 0) {
    await tx.connection.deleteMany({
      where: { id: { in: unwantedConnections.map(({ id }) => id) } },
    });
  }
  if (removedIds.length > 0) {
    await tx.node.deleteMany({
      where: { workflowId, id: { in: removedIds } },
    });
  }
  if (created.length > 0) {
    await tx.node.createMany({ data: created });
  }
  if (updated.length > 0) {
    await tx.$executeRaw`
        UPDATE "Node" AS node
        SET "name" = incoming."name",
            "type" = incoming."type"::"NodeType",
            "position" = incoming."position",
            "data" = incoming."data",
            "updatedAt" = now() AT TIME ZONE 'UTC'
        FROM jsonb_to_recordset(${JSON.stringify(updated)}::jsonb)
          AS incoming("id" text, "name" text, "type" text, "position" jsonb, "data" jsonb)
        WHERE node."id" = incoming."id"
          AND node."workflowId" = ${workflowId}
      `;
  }

  const activatesSchedule = records.some(
    (record) =>
      isActiveSchedule(record) &&
      storedNodes.get(record.id)?.type !== record.type,
  );
  if (activatesSchedule) {
    await assertScheduleLimit(tx, userId, getScheduleLimit);
  }

  if (newConnections.length > 0) {
    await tx.connection.createMany({
      data: newConnections.map((connection) => ({
        workflowId,
        ...connection,
      })),
    });
  }

  return {
    workflow,
    graph: {
      id: workflow.id,
      name: workflow.name,
      userId,
      nodes: records.map(({ id, type, data }) => ({ id, type, data })),
      connections,
    },
  };
};

export const saveWorkflowGraph = async (input: GraphInput) => {
  let removed: StoredTrigger[] = [];
  const saved = await prisma.$transaction(
    (tx) =>
      writeWorkflowGraph(tx, input, (nodes) => {
        removed = nodes;
      }),
    { maxWait: 10_000, timeout: 20_000 },
  );
  if (input.nodes.some(({ type }) => isTimedTrigger(type))) {
    reloadSchedules();
  }
  void releaseTelegramTriggers(removed, input.userId);
  return saved;
};
