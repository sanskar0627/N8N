import type { ExecutionStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { readPreferences } from "../lib/preferences";

const RECENT_COUNT = 5;

export type RecentWorkflow = {
  id: string;
  name: string;
  status: ExecutionStatus | null;
  startedAt: Date | null;
};

const findRecentWorkflows = (userId: string) =>
  prisma.$queryRaw<RecentWorkflow[]>`
    SELECT recent."id", recent."name", run."status"::text AS "status", run."startedAt"
    FROM (
      SELECT "id", "name", "updatedAt"
      FROM "Workflow"
      WHERE "userId" = ${userId}
      ORDER BY "updatedAt" DESC
      LIMIT ${RECENT_COUNT}
    ) AS recent
    LEFT JOIN LATERAL (
      SELECT "status", "startedAt"
      FROM "Execution"
      WHERE "workflowId" = recent."id"
      ORDER BY "startedAt" DESC
      LIMIT 1
    ) AS run ON TRUE
    ORDER BY recent."updatedAt" DESC
  `;

const findUsage = async (userId: string) => {
  const [row] = await prisma.$queryRaw<
    Array<{
      preferences: unknown;
      workflowCount: number;
      activeScheduleCount: number;
    }>
  >`
    SELECT account."preferences",
      (
        SELECT COUNT(*)::int FROM "Workflow" WHERE "userId" = account."id"
      ) AS "workflowCount",
      (
        SELECT COUNT(*)::int
        FROM "Node" node
        JOIN "Workflow" workflow ON workflow."id" = node."workflowId"
        WHERE workflow."userId" = account."id"
          AND node."type" IN ('SCHEDULE_TRIGGER', 'RSS_TRIGGER')
          AND node."data"->'schedule'->'active' = 'true'::jsonb
      ) AS "activeScheduleCount"
    FROM "user" account
    WHERE account."id" = ${userId}
  `;
  return {
    preferences: readPreferences(row?.preferences),
    workflowCount: row?.workflowCount ?? 0,
    activeScheduleCount: row?.activeScheduleCount ?? 0,
  };
};

export const getShell = async (userId: string) => {
  const [recent, usage] = await Promise.all([
    findRecentWorkflows(userId),
    findUsage(userId),
  ]);
  return { recent, ...usage };
};

export const getSavedPreferences = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { preferences: true },
  });
  return readPreferences(user?.preferences);
};
