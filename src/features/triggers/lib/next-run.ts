import { type CronFields, parseCron } from "./cron";
import { createDayResolver, toWallClock } from "./time-zone";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const MAX_DAYS_AHEAD = 366 * 9;

const matchesDay = (fields: CronFields, dayStart: number) => {
  const date = new Date(dayStart);
  if (!fields.months.includes(date.getUTCMonth() + 1)) return false;

  const isLastDay = new Date(dayStart + DAY_MS).getUTCDate() === 1;
  const dayMatches = fields.lastDay
    ? isLastDay
    : fields.days.includes(date.getUTCDate());
  const weekdayMatches = fields.weekdays.includes(date.getUTCDay());

  return fields.anyDay || fields.anyWeekday
    ? dayMatches && weekdayMatches
    : dayMatches || weekdayMatches;
};

const firstRunOfDay = (
  fields: CronFields,
  dayStart: number,
  timeZone: string,
  after: number,
) => {
  const resolve = createDayResolver(dayStart, timeZone);
  let earliest: number | null = null;

  for (const hour of fields.hours) {
    for (const minute of fields.minutes) {
      const { instants, shifted } = resolve(
        dayStart + (hour * 60 + minute) * MINUTE_MS,
      );
      const candidates = fields.followsClock
        ? [instants[0] ?? shifted]
        : instants;
      for (const instant of candidates) {
        if (instant > after && (earliest === null || instant < earliest)) {
          earliest = instant;
        }
      }
    }
  }
  return earliest;
};

export const findNextRun = (
  fields: CronFields,
  timeZone: string,
  after: number,
): number | null => {
  const wallClock = toWallClock(after, timeZone);
  let dayStart = Math.floor(wallClock / DAY_MS) * DAY_MS - DAY_MS;

  for (let count = 0; count < MAX_DAYS_AHEAD; count++, dayStart += DAY_MS) {
    if (!matchesDay(fields, dayStart)) continue;
    const run = firstRunOfDay(fields, dayStart, timeZone, after);
    if (run !== null) return run;
  }
  return null;
};

export const getNextRun = (cron: string, timeZone: string, after: number) =>
  findNextRun(parseCron(cron), timeZone, after);

export const getNextRuns = (
  cron: string,
  timeZone: string,
  after: number,
  count: number,
) => {
  const fields = parseCron(cron);
  const runs: number[] = [];
  let from = after;
  while (runs.length < count) {
    const next = findNextRun(fields, timeZone, from);
    if (next === null) break;
    runs.push(next);
    from = next;
  }
  return runs;
};

export const getLatestRunWithin = (
  cron: string,
  timeZone: string,
  now: number,
  windowMs: number,
) => {
  const fields = parseCron(cron);
  let latest: number | null = null;
  let next = findNextRun(fields, timeZone, now - windowMs - 1);
  while (next !== null && next <= now) {
    latest = next;
    next = findNextRun(fields, timeZone, next);
  }
  return latest;
};
