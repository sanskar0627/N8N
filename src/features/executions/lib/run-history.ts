import { setTimeout as sleep } from "node:timers/promises";
import {
  FREE_RUN_HISTORY_DAYS,
  PRO_RUN_HISTORY_DAYS,
} from "@/config/constants";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { ExecutionStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { isConfirmedFree, type PolarUser } from "@/lib/polar-customer";

const DAY_MS = 24 * 60 * 60_000;
const BATCH_SIZE = 200;
const MAX_BATCHES = 50;
const USERS_PER_PAGE = 100;
const PAUSE_MS = 500;
const FIRST_SWEEP_MS = 2 * 60_000;
const NEXT_SWEEP_MS = 6 * 60 * 60_000;
const CONTINUE_SWEEP_MS = 5 * 60_000;
const RETRY_SWEEP_MS = 30 * 60_000;

type SweepOptions = {
  now?: number;
  pauseMs?: number;
  batchSize?: number;
  maxBatches?: number;
  isFree?: (user: PolarUser) => Promise<boolean>;
  shouldStop?: () => boolean;
};

const finishedBefore = (cutoff: Date) => ({
  startedAt: { lt: cutoff },
  status: { not: ExecutionStatus.RUNNING },
});

export const sweepRunHistory = async ({
  now = Date.now(),
  pauseMs = PAUSE_MS,
  batchSize = BATCH_SIZE,
  maxBatches = MAX_BATCHES,
  isFree = isConfirmedFree,
  shouldStop = () => false,
}: SweepOptions = {}) => {
  const freeCutoff = new Date(now - FREE_RUN_HISTORY_DAYS * DAY_MS);
  const proCutoff = new Date(now - PRO_RUN_HISTORY_DAYS * DAY_MS);
  let deleted = 0;
  let batches = 0;
  const isCutShort = () => batches >= maxBatches || shouldStop();

  const deleteBefore = async (userId: string, cutoff: Date) => {
    while (!isCutShort()) {
      const runs = await prisma.execution.findMany({
        where: { ...finishedBefore(cutoff), workflow: { userId } },
        select: { id: true },
        take: batchSize,
      });
      if (runs.length === 0) return;

      const { count } = await prisma.execution.deleteMany({
        where: {
          ...finishedBefore(cutoff),
          id: { in: runs.map(({ id }) => id) },
        },
      });
      deleted += count;
      batches++;
      await sleep(pauseMs, undefined, { ref: false });
      if (runs.length < batchSize) return;
    }
  };

  let lastUserId = "";
  while (!isCutShort()) {
    const users = await prisma.user.findMany({
      where: {
        id: { gt: lastUserId },
        workflows: {
          some: { executions: { some: finishedBefore(freeCutoff) } },
        },
      },
      orderBy: { id: "asc" },
      take: USERS_PER_PAGE,
      select: { id: true, email: true, name: true, emailVerified: true },
    });

    for (const user of users) {
      await deleteBefore(user.id, proCutoff);
      if (isCutShort()) break;

      const newer = await prisma.execution.findFirst({
        where: { ...finishedBefore(freeCutoff), workflow: { userId: user.id } },
        select: { id: true },
      });
      if (newer && (await isFree(user)))
        await deleteBefore(user.id, freeCutoff);
      if (isCutShort()) break;
      await sleep(pauseMs, undefined, { ref: false });
    }

    if (users.length < USERS_PER_PAGE) break;
    lastUserId = users[users.length - 1].id;
  }

  return { deleted, isComplete: !isCutShort() };
};

class RunHistoryCleanup {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private isStopped = false;

  start() {
    this.sweepIn(FIRST_SWEEP_MS);
  }

  stop() {
    this.isStopped = true;
    clearTimeout(this.timer);
  }

  private sweepIn(delay: number) {
    if (this.isStopped) return;
    const jitter = Math.random() * FIRST_SWEEP_MS;
    this.timer = setTimeout(() => void this.sweep(), delay + jitter);
    this.timer.unref();
  }

  private async sweep() {
    try {
      const { deleted, isComplete } = await sweepRunHistory({
        shouldStop: () => this.isStopped,
      });
      if (deleted > 0) {
        console.log(`[history] deleted ${deleted} old run(s)`);
      }
      this.sweepIn(isComplete ? NEXT_SWEEP_MS : CONTINUE_SWEEP_MS);
    } catch (error) {
      console.error(
        "[history] could not delete old runs:",
        toUserErrorMessage(error),
      );
      this.sweepIn(RETRY_SWEEP_MS);
    }
  }
}

const globalForCleanup = globalThis as unknown as {
  __m9mRunHistoryCleanup?: RunHistoryCleanup;
};

export const startRunHistoryCleanup = () => {
  if (!globalForCleanup.__m9mRunHistoryCleanup) {
    process.once("SIGTERM", () =>
      globalForCleanup.__m9mRunHistoryCleanup?.stop(),
    );
  }
  globalForCleanup.__m9mRunHistoryCleanup?.stop();
  globalForCleanup.__m9mRunHistoryCleanup = new RunHistoryCleanup();
  globalForCleanup.__m9mRunHistoryCleanup.start();
};
