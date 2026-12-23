import { createId } from "@paralleldrive/cuid2";
import { announceFailure } from "@/features/executions/lib/announce-failure";
import {
  toStoredErrorStack,
  toUserErrorMessage,
} from "@/features/executions/lib/execution-errors";
import { toStoredOutput } from "@/features/executions/lib/stored-output";
import type { WorkflowContext } from "@/features/executions/types";
import { Prisma } from "@/generated/prisma/client";
import { ExecutionStatus } from "@/generated/prisma/enums";
import { shouldUseInngest } from "@/inngest/utils";
import prisma from "@/lib/db";

export const MAX_RUN_MS = 30 * 60_000;

const MINUTE = 60_000;
const REAP_INTERVAL_MS = MINUTE;
const RETRY_FAILED_AFTER_MS = 30_000;
const INTERRUPTED_MESSAGE =
  "This run was interrupted before it finished, most likely by a server restart. Run it again if needed.";

const globalForRuns = globalThis as unknown as {
  __m9mActiveRuns?: Set<string>;
  __m9mLastReapAt?: number;
};
globalForRuns.__m9mActiveRuns ??= new Set();

export const activeRuns = globalForRuns.__m9mActiveRuns;

const processStartedAt = () => Date.now() - process.uptime() * 1000;

const isAbandonedWhere = () => {
  const now = Date.now();
  const cutoff = shouldUseInngest()
    ? now - 2 * 60 * MINUTE
    : Math.max(
        Math.min(processStartedAt(), now - 2 * MINUTE),
        now - MAX_RUN_MS - 5 * MINUTE,
      );

  return {
    status: ExecutionStatus.RUNNING,
    startedAt: { lt: new Date(cutoff) },
    id: { notIn: [...activeRuns] },
  };
};

const abandonedData = () => ({
  status: ExecutionStatus.FAILED,
  completedAt: new Date(),
  error: INTERRUPTED_MESSAGE,
});

export const reapAbandonedExecutions = async () => {
  const now = Date.now();
  if (now - (globalForRuns.__m9mLastReapAt ?? 0) < REAP_INTERVAL_MS) {
    return 0;
  }
  globalForRuns.__m9mLastReapAt = now;

  try {
    const closed = await prisma.execution.updateManyAndReturn({
      where: isAbandonedWhere(),
      data: abandonedData(),
      select: { id: true },
    });
    if (closed.length > 0) {
      console.warn(`[executions] closed ${closed.length} interrupted run(s)`);
    }
    for (const { id } of closed) announceFailure({ executionId: id });
    return closed.length;
  } catch (error) {
    console.error("[executions] cleanup failed:", toUserErrorMessage(error));
    return 0;
  }
};

export const loadWithoutAbandoned = async <T>(
  load: () => Promise<T>,
): Promise<T> => {
  const [closed, loaded] = await Promise.all([
    reapAbandonedExecutions(),
    load(),
  ]);
  return closed > 0 ? load() : loaded;
};

export const claimExecution = async (
  workflowId: string,
  inngestEventId: string,
): Promise<{ executionId: string; claimed: boolean }> => {
  const created = await prisma.execution.createManyAndReturn({
    data: [{ id: createId(), workflowId, inngestEventId }],
    skipDuplicates: true,
    select: { id: true },
  });
  if (created[0]) {
    return { executionId: created[0].id, claimed: true };
  }

  const { id } = await prisma.execution.findUniqueOrThrow({
    where: { inngestEventId },
    select: { id: true },
  });
  const abandoned = isAbandonedWhere();
  const { count } = await prisma.execution.updateMany({
    where: {
      id,
      OR: [
        {
          status: ExecutionStatus.FAILED,
          completedAt: { lt: new Date(Date.now() - RETRY_FAILED_AFTER_MS) },
        },
        ...(activeRuns.has(id)
          ? []
          : [{ status: abandoned.status, startedAt: abandoned.startedAt }]),
      ],
    },
    data: {
      status: ExecutionStatus.RUNNING,
      startedAt: new Date(),
      completedAt: null,
      error: null,
      errorStack: null,
      output: Prisma.DbNull,
    },
  });

  return { executionId: id, claimed: count === 1 };
};

type Outcome = {
  context: WorkflowContext;
  warnings?: string[];
  skipped?: string[];
  failed?: Record<string, string>;
  error?: unknown;
  failedStep?: string;
  hops?: number;
};

export const finishExecution = async (
  executionId: string,
  { context, warnings, skipped, failed, error, failedStep, hops }: Outcome,
): Promise<string | undefined> => {
  const message = error === undefined ? undefined : toUserErrorMessage(error);
  const data = {
    status:
      error === undefined ? ExecutionStatus.SUCCESS : ExecutionStatus.FAILED,
    completedAt: new Date(),
    error: message ?? null,
    errorStack: error === undefined ? null : toStoredErrorStack(error),
  };
  const where = { id: executionId };

  try {
    await prisma.execution.updateMany({
      where,
      data: {
        ...data,
        output: toStoredOutput(
          context,
          warnings,
          skipped,
          failed,
        ) as Prisma.InputJsonObject,
      },
    });
  } catch (writeError) {
    console.error(
      `[executions] could not save output of ${executionId}:`,
      toUserErrorMessage(writeError),
    );
    await prisma.execution.updateMany({ where, data });
  }

  if (message !== undefined) {
    announceFailure({ executionId, step: failedStep, hops });
  }
  return message;
};
