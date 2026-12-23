import { z } from "zod";
import {
  CronError,
  getSmallestGapMinutes,
  parseCron,
} from "@/features/triggers/lib/cron";
import { getNextRun } from "@/features/triggers/lib/next-run";
import { isValidTimeZone } from "@/features/triggers/lib/time-zone";

export const MIN_INTERVAL_MINUTES = 5;
export const INTERVAL_CHOICES = [5, 10, 15, 20, 30] as const;

const minuteSchema = z.number().int().min(0).max(59);
const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time");

export const scheduleRuleSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("minutes"),
    every: z.union(INTERVAL_CHOICES.map((value) => z.literal(value))),
  }),
  z.object({ mode: z.literal("hourly"), minute: minuteSchema }),
  z.object({ mode: z.literal("daily"), time: timeSchema }),
  z.object({ mode: z.literal("weekdays"), time: timeSchema }),
  z.object({
    mode: z.literal("weekly"),
    time: timeSchema,
    days: z
      .array(z.number().int().min(0).max(6))
      .min(1, "Choose at least one day")
      .max(7)
      .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
  }),
  z.object({
    mode: z.literal("monthly"),
    time: timeSchema,
    day: z.union([z.number().int().min(1).max(28), z.literal("last")]),
  }),
  z.object({
    mode: z.literal("cron"),
    cron: z.string().trim().min(1, "Enter a schedule").max(200),
  }),
]);

export type ScheduleRule = z.infer<typeof scheduleRuleSchema>;
export type ScheduleMode = ScheduleRule["mode"];

export const toCron = (rule: ScheduleRule): string => {
  if (rule.mode === "cron") return rule.cron;
  if (rule.mode === "minutes") return `*/${rule.every} * * * *`;
  if (rule.mode === "hourly") return `${rule.minute} * * * *`;

  const [hour, minute] = rule.time.split(":").map(Number);
  const at = `${minute} ${hour}`;
  switch (rule.mode) {
    case "daily":
      return `${at} * * *`;
    case "weekdays":
      return `${at} * * 1-5`;
    case "weekly":
      return `${at} * * ${rule.days.join(",")}`;
    case "monthly":
      return `${at} ${rule.day === "last" ? "L" : rule.day} * *`;
  }
};

export const getCronProblem = (cron: string): string | null => {
  try {
    const fields = parseCron(cron);
    if (getSmallestGapMinutes(fields) < MIN_INTERVAL_MINUTES) {
      return `Leave at least ${MIN_INTERVAL_MINUTES} minutes between runs`;
    }
    return getNextRun(cron, "UTC", Date.now()) === null
      ? "This date never comes, so it would never run"
      : null;
  } catch (error) {
    return error instanceof CronError
      ? error.message
      : "This schedule can't be read";
  }
};

export const scheduleInputSchema = z
  .object({
    rule: scheduleRuleSchema,
    timezone: z
      .string()
      .max(64)
      .refine(isValidTimeZone, "Choose a time zone from the list"),
    active: z.boolean(),
  })
  .superRefine(({ rule }, ctx) => {
    if (rule.mode !== "cron") return;
    const problem = getCronProblem(rule.cron);
    if (problem) {
      ctx.addIssue({
        code: "custom",
        path: ["rule", "cron"],
        message: problem,
      });
    }
  });

export type ScheduleInput = z.infer<typeof scheduleInputSchema>;

export const savedScheduleSchema = scheduleInputSchema.and(
  z.object({
    activatedAt: z.iso.datetime(),
    activeSince: z.iso.datetime().optional(),
  }),
);

export type SavedSchedule = z.infer<typeof savedScheduleSchema>;

export const readSchedule = (value: unknown): SavedSchedule | null =>
  savedScheduleSchema.safeParse(value).data ?? null;
