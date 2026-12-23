import { type ExecutionStatus, Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/db";
import { containsText } from "@/lib/list-input";

type RunFilter = {
  userId: string;
  workflowId?: string;
  status?: ExecutionStatus | null;
  search: string;
  page: number;
  pageSize: number;
};

type RunRow = {
  id: string;
  status: ExecutionStatus;
  startedAt: Date;
  completedAt: Date | null;
  error: string | null;
  workflowId: string;
  workflowName: string;
};

const findPage = async (filter: RunFilter) => {
  const { userId, workflowId, status, search, page, pageSize } = filter;
  const skip = (page - 1) * pageSize;
  const rows = await prisma.$queryRaw<RunRow[]>`
    SELECT run."id", run."status"::text AS "status", run."startedAt", run."completedAt", run."error",
      workflow."id" AS "workflowId", workflow."name" AS "workflowName"
    FROM "Workflow" workflow
    CROSS JOIN LATERAL (
      SELECT "id", "status", "startedAt", "completedAt", "error"
      FROM "Execution"
      WHERE "workflowId" = workflow."id"
        ${status ? Prisma.sql`AND "status" = ${status}::"ExecutionStatus"` : Prisma.empty}
      ORDER BY "startedAt" DESC, "id" DESC
      LIMIT ${skip + pageSize}
    ) AS run
    WHERE workflow."userId" = ${userId}
      ${workflowId ? Prisma.sql`AND workflow."id" = ${workflowId}` : Prisma.empty}
      ${search ? Prisma.sql`AND workflow."name" ILIKE ${`%${containsText(search).contains}%`}` : Prisma.empty}
    ORDER BY run."startedAt" DESC, run."id" DESC
    LIMIT ${pageSize} OFFSET ${skip}
  `;
  return rows.map(({ workflowName, ...run }) => ({
    ...run,
    workflow: { id: run.workflowId, name: workflowName },
  }));
};

const countRuns = ({ userId, workflowId, status, search }: RunFilter) =>
  prisma.execution.count({
    where: {
      status: status ?? undefined,
      workflow: {
        userId,
        id: workflowId,
        name: search ? containsText(search) : undefined,
      },
    },
  });

export const listRuns = async (filter: RunFilter) => {
  const [items, totalCount] = await Promise.all([
    findPage(filter),
    countRuns(filter),
  ]);
  return { items, totalCount };
};
