import { STORED_SECRET_FLAG } from "@/features/workflows/lib/stored-secret";

const LIVE_DATA_KEYS = [
  STORED_SECRET_FLAG,
  "sample",
  "connectedAt",
  "botId",
  "botUsername",
  "feedCheck",
  "feedTitle",
];

export const getLiveData = (data: Record<string, unknown> | undefined) =>
  Object.fromEntries(
    Object.entries(data ?? {}).filter(([key]) => LIVE_DATA_KEYS.includes(key)),
  );

export const withoutLiveData = (data: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(data).filter(([key]) => !LIVE_DATA_KEYS.includes(key)),
  );
