import {
  createDayResolver,
  toWallClock,
} from "@/features/triggers/lib/time-zone";

const DAY_MS = 24 * 60 * 60_000;
export const CHART_DAYS = 7;
export const BUCKET_MS = 15 * 60_000;

export type RunBucket = {
  bucket: number;
  succeeded: number;
  failed: number;
  running: number;
  totalMs: number;
};

export type DayStats = {
  date: string;
  label: string;
  fullLabel: string;
  succeeded: number;
  failed: number;
  running: number;
};

export type WeekStats = {
  days: DayStats[];
  total: number;
  succeeded: number;
  failed: number;
  successRate: number | null;
  averageMs: number | null;
};

const getDayStart = (instant: number, timeZone: string) =>
  Math.floor(toWallClock(instant, timeZone) / DAY_MS) * DAY_MS;

export const getWindowStart = (now: number, timeZone: string) => {
  const firstDay = getDayStart(now, timeZone) - (CHART_DAYS - 1) * DAY_MS;
  const { instants, shifted } = createDayResolver(firstDay, timeZone)(firstDay);
  return instants[0] ?? shifted;
};

const formatDay = (dayStart: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(
    dayStart,
  );

export const getSuccessRate = (succeeded: number, failed: number) => {
  const finished = succeeded + failed;
  if (finished === 0) return null;
  const rate = Math.round((succeeded / finished) * 100);
  if (failed > 0 && rate === 100) return 99;
  if (succeeded > 0 && rate === 0) return 1;
  return rate;
};

export const summarizeWeek = (
  buckets: readonly RunBucket[],
  now: number,
  timeZone: string,
): WeekStats => {
  const today = getDayStart(now, timeZone);
  const days = Array.from({ length: CHART_DAYS }, (_, index) => {
    const start = today - (CHART_DAYS - 1 - index) * DAY_MS;
    return {
      start,
      date: new Date(start).toISOString().slice(0, 10),
      label: start === today ? "Today" : formatDay(start, { weekday: "short" }),
      fullLabel: formatDay(start, {
        weekday: "long",
        month: "long",
        day: "numeric",
      }),
      succeeded: 0,
      failed: 0,
      running: 0,
    };
  });
  const byStart = new Map(days.map((day) => [day.start, day]));
  let totalMs = 0;

  for (const entry of buckets) {
    const day = byStart.get(getDayStart(entry.bucket * BUCKET_MS, timeZone));
    if (!day) continue;
    day.succeeded += entry.succeeded;
    day.failed += entry.failed;
    day.running += entry.running;
    totalMs += entry.totalMs;
  }

  const sum = (key: "succeeded" | "failed" | "running") =>
    days.reduce((total, day) => total + day[key], 0);
  const succeeded = sum("succeeded");
  const failed = sum("failed");

  return {
    days: days.map(({ start: _start, ...day }) => day),
    total: succeeded + failed + sum("running"),
    succeeded,
    failed,
    successRate: getSuccessRate(succeeded, failed),
    averageMs: succeeded > 0 ? totalMs / succeeded : null,
  };
};
