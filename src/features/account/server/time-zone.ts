import "server-only";

import { cookies } from "next/headers";
import { pickTimeZone } from "../lib/preferences";
import { TIME_ZONE_COOKIE } from "../lib/time-zone-cookie";
import { getSavedPreferences } from "./shell";

export const getTimeZone = async (userId: string) => {
  const [preferences, store] = await Promise.all([
    getSavedPreferences(userId),
    cookies(),
  ]);
  const cookie = store.get(TIME_ZONE_COOKIE)?.value;
  return {
    saved: preferences.timeZone,
    timeZone: pickTimeZone(
      preferences.timeZone,
      cookie && decodeURIComponent(cookie),
    ),
  };
};
