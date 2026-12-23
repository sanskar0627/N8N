import { toWallClock } from "@/features/triggers/lib/time-zone";

export const getGreeting = (
  now: number,
  timeZone: string,
  firstName: string,
) => {
  const hour = new Date(toWallClock(now, timeZone)).getUTCHours();
  const greeting =
    hour < 5 || hour >= 18
      ? "Good evening"
      : hour < 12
        ? "Good morning"
        : "Good afternoon";
  return firstName ? `${greeting}, ${firstName}` : greeting;
};
