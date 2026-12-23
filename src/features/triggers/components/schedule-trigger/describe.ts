import { type ScheduleRule, toCron } from "./schema";

export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const formatClock = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
};

export const formatOrdinal = (value: number) => {
  const suffix =
    value % 100 >= 11 && value % 100 <= 13
      ? "th"
      : (["th", "st", "nd", "rd"][value % 10] ?? "th");
  return `${value}${suffix}`;
};

export const describeRule = (rule: ScheduleRule): string => {
  switch (rule.mode) {
    case "minutes":
      return `Every ${rule.every} minutes`;
    case "hourly":
      return rule.minute === 0
        ? "Every hour, on the hour"
        : `Every hour at ${rule.minute} past`;
    case "daily":
      return `Every day at ${formatClock(rule.time)}`;
    case "weekdays":
      return `Monday to Friday at ${formatClock(rule.time)}`;
    case "weekly": {
      const days = rule.days.map((day) =>
        rule.days.length === 1 ? WEEKDAYS[day] : WEEKDAYS[day].slice(0, 3),
      );
      return `${rule.days.length === 7 ? "Every day" : `Every ${days.join(", ")}`} at ${formatClock(rule.time)}`;
    }
    case "monthly":
      return `Monthly on the ${rule.day === "last" ? "last day" : formatOrdinal(rule.day)} at ${formatClock(rule.time)}`;
    case "cron":
      return `Custom: ${toCron(rule)}`;
  }
};

const dayKey = (instant: number, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);

export const formatRun = (instant: number, timeZone: string, now: number) => {
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(instant);
  const day = dayKey(instant, timeZone);
  if (day === dayKey(now, timeZone)) return `Today at ${time}`;
  if (day === dayKey(now + 86_400_000, timeZone)) return `Tomorrow at ${time}`;

  const date = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
    year:
      day.slice(0, 4) === dayKey(now, timeZone).slice(0, 4)
        ? undefined
        : "numeric",
  }).format(instant);
  return `${date} at ${time}`;
};
