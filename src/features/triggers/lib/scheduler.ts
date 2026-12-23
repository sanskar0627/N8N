import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { reapAbandonedExecutions } from "@/features/executions/lib/execution-store";
import { asRecord } from "@/features/executions/lib/record";
import { startTriggeredWorkflow } from "@/features/executions/lib/start-workflow";
import { readSchedule } from "@/features/triggers/components/schedule-trigger/schema";
import {
  buildScheduleData,
  getScheduleEventId,
  getScheduleEventPrefix,
} from "@/features/triggers/components/schedule-trigger/utils";
import { runFeedSlot } from "@/features/triggers/server/feed-check";
import { isSchedulePaused } from "@/features/triggers/server/paused-schedules";
import { ExecutionStatus, NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import {
  type DueRun,
  isScheduledSlot,
  MISSED_RUN_GRACE_MS,
  SchedulePlanner,
  type ScheduleRow,
} from "./schedule-planner";

const RELOAD_INTERVAL_MS = 10 * 60_000;
const RETRY_INTERVAL_MS = 30_000;
const MAX_SLEEP_MS = 30_000;
const CHANGE_DELAY_MS = 200;
const MAX_CONCURRENT_RUNS = 10;

const loadSchedules = () =>
  prisma.$queryRaw<ScheduleRow[]>`
    SELECT "id" AS "nodeId", "data"->'schedule' AS "schedule"
    FROM "Node"
    WHERE "type" = 'SCHEDULE_TRIGGER'
      AND "data"->'schedule'->'active' = 'true'::jsonb
  `;

const loadFeeds = () =>
  prisma.$queryRaw<ScheduleRow[]>`
    SELECT "id" AS "nodeId", "data"->'schedule' AS "schedule"
    FROM "Node"
    WHERE "type" = 'RSS_TRIGGER'
      AND "data"->'schedule'->'active' = 'true'::jsonb
  `;

export const runScheduledSlot = async ({ nodeId, slot }: DueRun) => {
  const node = await prisma.node.findFirst({
    where: { id: nodeId, type: NodeType.SCHEDULE_TRIGGER },
    select: {
      workflowId: true,
      data: true,
      workflow: {
        select: {
          user: {
            select: { id: true, email: true, name: true, emailVerified: true },
          },
        },
      },
    },
  });
  const schedule = asRecord(node?.data).schedule;
  const saved = readSchedule(schedule);
  if (!node || !saved || !isScheduledSlot(schedule, slot)) return "changed";
  if (await isSchedulePaused(node.workflow.user, nodeId)) return "paused";

  await reapAbandonedExecutions();
  const eventId = getScheduleEventId(nodeId, slot);
  const blocking = await prisma.execution.findFirst({
    where: {
      OR: [
        { inngestEventId: eventId },
        {
          workflowId: node.workflowId,
          status: ExecutionStatus.RUNNING,
          inngestEventId: { startsWith: getScheduleEventPrefix(nodeId) },
        },
      ],
    },
    orderBy: { startedAt: "desc" },
    select: { inngestEventId: true },
  });
  if (blocking) {
    return blocking.inngestEventId === eventId ? "duplicate" : "overlap";
  }

  const { duplicate, run } = await startTriggeredWorkflow(node.workflowId, {
    initialData: buildScheduleData(slot, saved.timezone),
    eventId,
    startNodeId: nodeId,
  });
  if (duplicate) return "duplicate";
  await run();
  return "ran";
};

class Scheduler {
  private planner = new SchedulePlanner();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private reloadAt = 0;
  private isStopped = false;
  private isTicking = false;
  private queue: DueRun[] = [];
  private busy = new Set<string>();

  constructor(
    private load: () => Promise<ScheduleRow[]>,
    private runSlot: (due: DueRun) => Promise<string>,
  ) {}

  start() {
    this.wakeIn(1_000);
  }

  stop() {
    this.isStopped = true;
    clearTimeout(this.timer);
  }

  reload() {
    this.reloadAt = 0;
    if (!this.isTicking) this.wakeIn(CHANGE_DELAY_MS);
  }

  private wakeIn(delay: number) {
    if (this.isStopped) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.tick(), delay);
    this.timer.unref();
  }

  private async tick() {
    if (this.isTicking || this.isStopped) return;
    this.isTicking = true;
    try {
      this.enqueue(this.planner.takeDue(Date.now()));
      if (Date.now() >= this.reloadAt) {
        this.reloadAt = Date.now() + RELOAD_INTERVAL_MS;
        try {
          const rows = await this.load();
          this.enqueue(this.planner.replaceAll(rows, Date.now()));
        } catch (error) {
          this.reloadAt = Date.now() + RETRY_INTERVAL_MS;
          throw error;
        }
      }
    } catch (error) {
      console.error(
        "[scheduler] could not load schedules:",
        toUserErrorMessage(error),
      );
    } finally {
      this.isTicking = false;
      const next = Math.min(
        this.planner.getNextAt() ?? Number.POSITIVE_INFINITY,
        this.reloadAt,
      );
      this.wakeIn(
        Math.min(Math.max(next - Date.now(), CHANGE_DELAY_MS), MAX_SLEEP_MS),
      );
    }
  }

  private enqueue(due: DueRun[]) {
    for (const item of due) {
      if (this.busy.has(item.nodeId)) {
        console.warn(
          `[scheduler] skipped ${item.nodeId}: the previous run is still going`,
        );
        continue;
      }
      this.queue = [
        ...this.queue.filter((queued) => queued.nodeId !== item.nodeId),
        item,
      ];
    }
    this.drain();
  }

  private retryLater(item: DueRun) {
    if (Date.now() - item.slot > MISSED_RUN_GRACE_MS) return;
    setTimeout(() => this.enqueue([item]), RETRY_INTERVAL_MS).unref();
  }

  private drain() {
    while (!this.isStopped && this.busy.size < MAX_CONCURRENT_RUNS) {
      const item = this.queue.shift();
      if (!item) return;
      this.busy.add(item.nodeId);
      void this.runSlot(item)
        .then((outcome) => {
          if (outcome === "overlap") {
            console.warn(
              `[scheduler] skipped ${item.nodeId}: the previous run is still going`,
            );
          }
        })
        .catch((error) => {
          console.error(
            `[scheduler] could not run ${item.nodeId}:`,
            toUserErrorMessage(error),
          );
          this.retryLater(item);
        })
        .finally(() => {
          this.busy.delete(item.nodeId);
          this.drain();
        });
    }
  }
}

const globalForScheduler = globalThis as unknown as {
  __m9mSchedulers?: Scheduler[];
};

const stopSchedulers = () => {
  for (const scheduler of globalForScheduler.__m9mSchedulers ?? []) {
    scheduler.stop();
  }
};

export const startScheduler = () => {
  if (!globalForScheduler.__m9mSchedulers) {
    process.once("SIGTERM", stopSchedulers);
  }
  stopSchedulers();
  globalForScheduler.__m9mSchedulers = [
    new Scheduler(loadSchedules, runScheduledSlot),
    new Scheduler(loadFeeds, runFeedSlot),
  ];
  for (const scheduler of globalForScheduler.__m9mSchedulers) scheduler.start();
};

export const reloadSchedules = () => {
  for (const scheduler of globalForScheduler.__m9mSchedulers ?? []) {
    scheduler.reload();
  }
};
