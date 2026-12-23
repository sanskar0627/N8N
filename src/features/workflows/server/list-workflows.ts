import { type ExecutionStatus, NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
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
