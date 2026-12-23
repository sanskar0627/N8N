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
import type { NodeType } from "@/generated/prisma/enums";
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
  const nodeIds = nodes.map((node) => node.id);

  await lockWorkflow(tx, workflowId, userId);

  if (credentialRefs.length > 0) {
    const credentials = await tx.credential.findMany({
      where: {
        id: { in: [...new Set(credentialRefs.map((r) => r.credentialId))] },
        userId,
      },
      select: { id: true, type: true },
    });
    const invalid = findInvalidNodeCredentialRef(credentialRefs, credentials);
    if (invalid) {
      throw new TRPCError({ code: "BAD_REQUEST", message: invalid });
    }
  }

  const taken = await tx.node.count({
    where: { id: { in: nodeIds }, workflowId: { not: workflowId } },
  });
  if (taken > 0) {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "Some steps already belong to another workflow. Reload the page and add them again.",
    });
  }

  const stored = new Map(
    (
      await tx.node.findMany({
        where: { workflowId },
        select: { id: true, type: true, data: true },
      })
    ).map((node) => [node.id, node]),
  );

  const records = nodes.map((node) => {
    const type = node.type as NodeType;
    return {
      id: node.id,
      workflowId,
      name: type,
      type,
      position: { x: node.position.x, y: node.position.y },
      data: mergeStoredNodeData(
        { type, data: node.data },
        stored.get(node.id),
        persistNodeSecret,
      ) as Prisma.InputJsonObject,
    };
  });
  const created = records.filter((record) => !stored.has(record.id));
  const updated = records.filter((record) => stored.has(record.id));

  const typeById = new Map(records.map(({ id, type }) => [id, type]));
  onRemoved?.(
    [...stored.values()]
      .filter(({ id, type }) => typeById.get(id) !== type)
      .map((node) => ({ ...node, workflowId })),
  );

  await tx.connection.deleteMany({ where: { workflowId } });
  await tx.node.deleteMany({
    where: { workflowId, id: { notIn: nodeIds } },
  });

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
          AND (node."type"::text, node."position", node."data")
            IS DISTINCT FROM (incoming."type", incoming."position", incoming."data")
      `;
  }

  const activatesSchedule = records.some(
    (record) =>
      isActiveSchedule(record) && stored.get(record.id)?.type !== record.type,
  );
  if (activatesSchedule) {
    await assertScheduleLimit(tx, userId, getScheduleLimit);
  }

  if (connections.length > 0) {
    await tx.connection.createMany({
      data: connections.map((connection) => ({
        workflowId,
        ...connection,
      })),
    });
  }

  return tx.workflow.update({
    where: { id: workflowId },
    data: { updatedAt: new Date() },
  });
};

export const saveWorkflowGraph = async (input: GraphInput) => {
  let removed: StoredTrigger[] = [];
  const workflow = await prisma.$transaction(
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
  return workflow;
};
