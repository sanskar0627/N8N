import { toCurrentTimeZoneName } from "@/features/triggers/lib/time-zone";
import { TIME_ZONE_COOKIE } from "./time-zone-cookie";

const MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

export const rememberDeviceTimeZone = () => {
  const timeZone = toCurrentTimeZoneName(
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  );
  document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(timeZone)}; path=/; max-age=${MAX_AGE_SECONDS}; samesite=lax`;
  return document.cookie.includes(`${TIME_ZONE_COOKIE}=`) ? timeZone : null;
};
