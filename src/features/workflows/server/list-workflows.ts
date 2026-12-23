import { type ExecutionStatus, NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { containsText } from "@/lib/list-input";
import { asRecord } from "./graph";

export type LastRun = {
  id: string;
  status: ExecutionStatus;
  startedAt: Date;
};

const findLastRuns = async (workflowIds: string[]) => {
  if (workflowIds.length === 0) return new Map<string, LastRun>();

  const rows = await prisma.$queryRaw<Array<LastRun & { workflowId: string }>>`
    SELECT picked."workflowId", run."id", run."status"::text AS "status", run."startedAt"
    FROM unnest(${workflowIds}::text[]) AS picked("workflowId")
    CROSS JOIN LATERAL (
      SELECT "id", "status", "startedAt"
      FROM "Execution"
      WHERE "workflowId" = picked."workflowId"
      ORDER BY "startedAt" DESC
      LIMIT 1
    ) AS run
  `;
  return new Map(rows.map(({ workflowId, ...run }) => [workflowId, run]));
};

type ListedRow = {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  stepTypes: NodeType[];
  runId: string | null;
  runStatus: ExecutionStatus;
  runStartedAt: Date;
};

export const listWorkflows = async ({
  userId,
  search,
  skip,
  take,
}: {
  userId: string;
  search: string;
  skip: number;
  take: number;
}) => {
  const rows = await prisma.$queryRaw<ListedRow[]>`
    SELECT listed.*, run."id" AS "runId", run."status"::text AS "runStatus", run."startedAt" AS "runStartedAt",
      ARRAY(
        SELECT node."type"::text
        FROM "Node" node
        WHERE node."workflowId" = listed."id" AND node."type" <> 'INITIAL'
        ORDER BY CASE jsonb_typeof(node."position"->'x')
          WHEN 'number' THEN (node."position"->>'x')::float8 ELSE 0 END, node."id"
      ) AS "stepTypes"
    FROM (
      SELECT "id", "name", "createdAt", "updatedAt"
      FROM "Workflow"
      WHERE "userId" = ${userId}
        AND "name" ILIKE ${`%${containsText(search).contains}%`}
      ORDER BY "updatedAt" DESC, "id"
      LIMIT ${take} OFFSET ${skip}
    ) AS listed
    LEFT JOIN LATERAL (
      SELECT "id", "status", "startedAt"
      FROM "Execution"
      WHERE "workflowId" = listed."id"
      ORDER BY "startedAt" DESC
      LIMIT 1
    ) AS run ON TRUE
    ORDER BY listed."updatedAt" DESC, listed."id"
  `;
  return rows.map(({ runId, runStatus, runStartedAt, ...workflow }) => ({
    ...workflow,
    lastRun: runId
      ? { id: runId, status: runStatus, startedAt: runStartedAt }
      : null,
  }));
};

const getX = (position: unknown) => Number(asRecord(position).x) || 0;

export const addListDetails = async <T extends { id: string }>(
  workflows: T[],
) => {
  const ids = workflows.map(({ id }) => id);
  const [lastRuns, nodes] = await Promise.all([
    findLastRuns(ids),
    prisma.node.findMany({
      where: { workflowId: { in: ids }, type: { not: NodeType.INITIAL } },
      select: { workflowId: true, type: true, position: true },
    }),
  ]);
  nodes.sort((a, b) => getX(a.position) - getX(b.position));

  const typesById = new Map<string, NodeType[]>();
  for (const { workflowId, type } of nodes) {
    const types = typesById.get(workflowId) ?? [];
    types.push(type);
    typesById.set(workflowId, types);
  }

  return workflows.map((workflow) => ({
    ...workflow,
    stepTypes: typesById.get(workflow.id) ?? [],
    lastRun: lastRuns.get(workflow.id) ?? null,
  }));
};
