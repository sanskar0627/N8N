import { PRO_SCHEDULE_LIMIT } from "@/config/constants";
import { loadWithoutAbandoned } from "@/features/executions/lib/execution-store";
import { findPausedSchedules } from "@/features/triggers/server/paused-schedules";
import { toClientNodeData } from "@/features/workflows/server/graph";
import prisma from "@/lib/db";
import { isOwnerAccount } from "@/lib/owner-accounts";
import type { PolarUser } from "@/lib/polar-customer";
import { findTrialEnd } from "@/lib/pro-trial";
import {
  type FailedRun,
  getAttentionItems,
  type WorkflowSteps,
} from "../lib/attention";
import { buildBoard, type ConnectionRow, type RunRow } from "../lib/board";
import { pickShownBoard } from "../lib/board-layout";
import { getWindowStart, type RunBucket, summarizeWeek } from "../lib/stats";
import { getUpcomingRuns, type ScheduleRow } from "../lib/upcoming";

const RECENT_COUNT = 5;
const MAX_OUTPUT_BYTES = 300_000;
const CHECKED_WORKFLOWS = 30;
const MAX_FAILED = 20;

const findRunBuckets = (userId: string, since: Date) =>
  prisma.$queryRaw<RunBucket[]>`
    SELECT FLOOR(EXTRACT(EPOCH FROM run."startedAt") / 900)::int AS "bucket",
      COUNT(*) FILTER (WHERE run."status" = 'SUCCESS')::int AS "succeeded",
      COUNT(*) FILTER (WHERE run."status" = 'FAILED')::int AS "failed",
      COUNT(*) FILTER (WHERE run."status" = 'RUNNING')::int AS "running",
      COALESCE(
        SUM(EXTRACT(EPOCH FROM run."completedAt" - run."startedAt") * 1000)
          FILTER (WHERE run."status" = 'SUCCESS'),
        0
      )::float8 AS "totalMs"
    FROM "Execution" run
    JOIN "Workflow" workflow ON workflow."id" = run."workflowId"
    WHERE workflow."userId" = ${userId}
      AND run."startedAt" >= ${since}
    GROUP BY 1
  `;

const findFailedRuns = (userId: string) =>
  prisma.$queryRaw<FailedRun[]>`
    SELECT run."id" AS "executionId", workflow."id" AS "workflowId",
      workflow."name" AS "workflowName", run."startedAt", LEFT(run."error", 300) AS "error"
    FROM "Workflow" workflow
    CROSS JOIN LATERAL (
      SELECT "id", "status", "startedAt", "error"
      FROM "Execution"
      WHERE "workflowId" = workflow."id"
      ORDER BY "startedAt" DESC
      LIMIT 1
    ) AS run
    WHERE workflow."userId" = ${userId}
      AND run."status" = 'FAILED'
    ORDER BY run."startedAt" DESC
    LIMIT ${MAX_FAILED}
  `;

type StepRow = {
  id: string;
  workflowId: string;
  workflowName: string;
  type: string;
  position: unknown;
  data: unknown;
};

const findSteps = async (userId: string): Promise<WorkflowSteps[]> => {
  const rows = await prisma.$queryRaw<StepRow[]>`
    SELECT node."id", recent."id" AS "workflowId", recent."name" AS "workflowName",
      node."type"::text AS "type", node."position", node."data" - 'sample' - 'feedState' AS "data"
    FROM (
      SELECT "id", "name", "updatedAt"
      FROM "Workflow"
      WHERE "userId" = ${userId}
      ORDER BY "updatedAt" DESC
      LIMIT ${CHECKED_WORKFLOWS}
    ) AS recent
    JOIN "Node" node ON node."workflowId" = recent."id"
    ORDER BY recent."updatedAt" DESC, recent."id"
  `;

  const workflows = new Map<string, WorkflowSteps>();
  for (const { id, workflowId, workflowName, type, position, data } of rows) {
    const workflow = workflows.get(workflowId) ?? {
      id: workflowId,
      name: workflowName,
      nodes: [],
    };
    workflow.nodes.push({
      id,
      type,
      position: position as { x: number; y: number },
      data: toClientNodeData({ type, data }),
    });
    workflows.set(workflowId, workflow);
  }
  return [...workflows.values()];
};

const findActiveSchedules = (userId: string) =>
  prisma.$queryRaw<ScheduleRow[]>`
    SELECT node."id" AS "nodeId", workflow."id" AS "workflowId",
      workflow."name" AS "workflowName", node."data"->'schedule' AS "schedule",
      node."type" = 'RSS_TRIGGER' AS "isFeed"
    FROM "Node" node
    JOIN "Workflow" workflow ON workflow."id" = node."workflowId"
    WHERE workflow."userId" = ${userId}
      AND node."type" IN ('SCHEDULE_TRIGGER', 'RSS_TRIGGER')
      AND node."data"->'schedule'->'active' = 'true'::jsonb
    LIMIT ${PRO_SCHEDULE_LIMIT}
  `;

const findProgress = async (userId: string) => {
  const [progress] = await prisma.$queryRaw<
    Array<{ hasWorkflow: boolean; hasRun: boolean; hasCredential: boolean }>
  >`
    SELECT
      EXISTS (SELECT 1 FROM "Workflow" WHERE "userId" = ${userId}) AS "hasWorkflow",
      EXISTS (
        SELECT 1 FROM "Execution" run
        JOIN "Workflow" workflow ON workflow."id" = run."workflowId"
        WHERE workflow."userId" = ${userId}
      ) AS "hasRun",
      EXISTS (SELECT 1 FROM "Credential" WHERE "userId" = ${userId}) AS "hasCredential"
  `;
  return progress;
};

const findRecentWorkflows = (userId: string) =>
  prisma.workflow.findMany({
    where: { userId },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: RECENT_COUNT,
    select: {
      id: true,
      name: true,
      updatedAt: true,
      connection: {
        select: {
          id: true,
          workflowId: true,
          fromNodeId: true,
          toNodeId: true,
          fromOutput: true,
        },
      },
    },
  }) satisfies Promise<Array<{ connection: ConnectionRow[] }>>;

const findLastRuns = (userId: string) =>
  prisma.$queryRaw<RunRow[]>`
    SELECT recent."id" AS "workflowId", run.*
    FROM (
      SELECT "id" FROM "Workflow"
      WHERE "userId" = ${userId}
      ORDER BY "updatedAt" DESC, "id"
      LIMIT ${RECENT_COUNT}
    ) AS recent
    CROSS JOIN LATERAL (
      SELECT "id", "status"::text AS "status", "startedAt", LEFT("error", 300) AS "error",
        CASE WHEN pg_column_size("output") < ${MAX_OUTPUT_BYTES} THEN "output" END AS "output"
      FROM "Execution"
      WHERE "workflowId" = recent."id"
      ORDER BY "startedAt" DESC
      LIMIT 1
    ) AS run
  `;

const findConnectedTypes = async (userId: string) =>
  (
    await prisma.credential.findMany({
      where: { userId },
      distinct: ["type"],
      select: { type: true },
    })
  ).map(({ type }) => type);

export const getHomeOverview = async (
  user: PolarUser,
  timeZone: string,
  now = Date.now(),
) => {
  const since = new Date(getWindowStart(now, timeZone));

  const [
    buckets,
    failedRuns,
    workflows,
    schedules,
    paused,
    progress,
    recent,
    lastRuns,
    connectedTypes,
    trialEndsAt,
  ] = await loadWithoutAbandoned(() =>
    Promise.all([
      findRunBuckets(user.id, since),
      findFailedRuns(user.id),
      findSteps(user.id),
      findActiveSchedules(user.id),
      findPausedSchedules(user),
      findProgress(user.id),
      findRecentWorkflows(user.id),
      findLastRuns(user.id),
      findConnectedTypes(user.id),
      findTrialEnd(user.id),
    ]),
  );
  const stepsById = new Map(workflows.map(({ id, nodes }) => [id, nodes]));
  const runById = new Map(lastRuns.map((run) => [run.workflowId, run]));
  const boards = recent.map(({ id, name, updatedAt, connection }) =>
    buildBoard({
      id,
      name,
      updatedAt,
      connections: connection,
      nodes: stepsById.get(id) ?? [],
      run: runById.get(id) ?? null,
    }),
  );
  const pausedNodeIds = new Set(paused.map(({ nodeId }) => nodeId));

  return {
    now,
    progress,
    boards,
    shownBoardId: pickShownBoard(boards)?.id,
    connectedTypes,
    canTryPro: trialEndsAt === null && !isOwnerAccount(user),
    week: summarizeWeek(buckets, now, timeZone),
    attention: getAttentionItems({
      failedRuns,
      workflows,
      pausedWorkflowIds: new Set(paused.map(({ workflowId }) => workflowId)),
    }),
    upcoming: getUpcomingRuns(
      schedules.filter(({ nodeId }) => !pausedNodeIds.has(nodeId)),
      now,
    ),
  };
};

export type HomeOverview = Awaited<ReturnType<typeof getHomeOverview>>;
