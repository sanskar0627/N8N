import {
  readSchedule,
  type ScheduleRule,
} from "@/features/triggers/components/schedule-trigger/schema";

export const FEED_INTERVALS = [15, 30, 60] as const;
export type FeedInterval = (typeof FEED_INTERVALS)[number];

export const DEFAULT_FEED_INTERVAL: FeedInterval = 15;
export const MAX_ITEMS_PER_CHECK = 10;
const MAX_ADDRESS_LENGTH = 2_000;

export const FEED_INTERVAL_LABELS: Record<FeedInterval, string> = {
  15: "Every 15 minutes",
  30: "Every 30 minutes",
  60: "Every hour",
};

export const toFeedRule = (interval: FeedInterval): ScheduleRule =>
  interval === 60
    ? { mode: "hourly", minute: 0 }
    : { mode: "minutes", every: interval };

export const readFeedInterval = (rule: unknown): FeedInterval | null =>
  FEED_INTERVALS.find(
    (interval) => JSON.stringify(toFeedRule(interval)) === JSON.stringify(rule),
  ) ?? null;

export const readFeedSchedule = (value: unknown) => {
  const schedule = readSchedule(value);
  const interval = schedule && readFeedInterval(schedule.rule);
  return schedule && interval ? { ...schedule, interval } : null;
};

export const normalizeFeedAddress = (value: string): string | null => {
  const address = value.trim().replace(/^feed:(?:\/\/)?/i, "");
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(address)
    ? address
    : `https://${address}`;
  if (!address || /\s/.test(address) || !URL.canParse(withScheme)) return null;
  const url = new URL(withScheme);
  const isWeb = ["http:", "https:"].includes(url.protocol);
  return isWeb &&
    url.hostname.includes(".") &&
    url.href.length <= MAX_ADDRESS_LENGTH
    ? url.href
    : null;
};

export type FeedCheck = { checkedAt: string; problem?: string };

export const readFeedCheck = (value: unknown): FeedCheck | null => {
  if (!value || typeof value !== "object") return null;
  const { checkedAt, problem } = value as Record<string, unknown>;
  return typeof checkedAt === "string"
    ? {
        checkedAt,
        ...(typeof problem === "string" ? { problem } : {}),
      }
    : null;
};
