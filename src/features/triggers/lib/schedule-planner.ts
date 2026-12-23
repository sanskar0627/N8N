import {
  readSchedule,
  toCron,
} from "@/features/triggers/components/schedule-trigger/schema";
import { getLatestRunWithin, getNextRun } from "./next-run";

export const MISSED_RUN_GRACE_MS = 15 * 60_000;

export type ScheduleRow = { nodeId: string; schedule: unknown };
export type DueRun = { nodeId: string; slot: number };

type Entry = {
  key: string;
  cron: string;
  timezone: string;
  activatedAt: number;
  nextAt: number | null;
};

const getLatestDue = (
  { cron, timezone, activatedAt }: Omit<Entry, "nextAt">,
  now: number,
) => {
  const slot = getLatestRunWithin(cron, timezone, now, MISSED_RUN_GRACE_MS);
  return slot !== null && slot > activatedAt ? slot : null;
};

export const isScheduledSlot = (schedule: unknown, slot: number) => {
  const saved = readSchedule(schedule);
  return (
    saved?.active === true &&
    slot > Date.parse(saved.activatedAt) &&
    getNextRun(toCron(saved.rule), saved.timezone, slot - 1) === slot
  );
};

export class SchedulePlanner {
  private entries = new Map<string, Entry>();

  get size() {
    return this.entries.size;
  }

  replaceAll(rows: ScheduleRow[], now: number): DueRun[] {
    const due: DueRun[] = [];
    const entries = new Map<string, Entry>();

    for (const { nodeId, schedule } of rows) {
      const saved = readSchedule(schedule);
      if (!saved?.active) continue;

      const key = JSON.stringify(saved);
      const known = this.entries.get(nodeId);
      if (known?.key === key) {
        entries.set(nodeId, known);
        continue;
      }

      const definition = {
        key,
        cron: toCron(saved.rule),
        timezone: saved.timezone,
        activatedAt: Date.parse(saved.activatedAt),
      };
      const missed = getLatestDue(definition, now);
      if (missed !== null) due.push({ nodeId, slot: missed });
      entries.set(nodeId, {
        ...definition,
        nextAt: getNextRun(definition.cron, definition.timezone, now),
      });
    }

    this.entries = entries;
    return due;
  }

  takeDue(now: number): DueRun[] {
    const due: DueRun[] = [];
    for (const [nodeId, entry] of this.entries) {
      if (entry.nextAt === null || entry.nextAt > now) continue;
      const slot = getLatestDue(entry, now);
      if (slot !== null) due.push({ nodeId, slot });
      entry.nextAt = getNextRun(entry.cron, entry.timezone, now);
    }
    return due;
  }

  getNextAt(): number | null {
    let earliest: number | null = null;
    for (const { nextAt } of this.entries.values()) {
      if (nextAt !== null && (earliest === null || nextAt < earliest)) {
        earliest = nextAt;
      }
    }
    return earliest;
  }
}
