import { toWallClock } from "@/features/triggers/lib/time-zone";
import { WEEKDAYS } from "./describe";

export const SCHEDULE_EVENT_PREFIX = "schedule-";

export const buildScheduleData = (slot: number, timezone: string) => {
  const local = new Date(toWallClock(slot, timezone));
  const iso = local.toISOString();
  return {
    schedule: {
      date: iso.slice(0, 10),
      time: iso.slice(11, 16),
      weekday: WEEKDAYS[local.getUTCDay()],
      timezone,
      timestamp: new Date(slot).toISOString(),
    },
  };
};

export const getScheduleEventPrefix = (nodeId: string) =>
  `${SCHEDULE_EVENT_PREFIX}${nodeId}-`;

export const getScheduleEventId = (nodeId: string, slot: number) =>
  `${getScheduleEventPrefix(nodeId)}${new Date(slot).toISOString().slice(0, 16)}Z`;
