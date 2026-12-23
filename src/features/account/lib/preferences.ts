import { z } from "zod";
import { isValidTimeZone } from "@/features/triggers/lib/time-zone";

export const FALLBACK_TIME_ZONE = "UTC";

const timeZoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, "Choose a time zone from the list");

export const preferencesSchema = z.object({
  timeZone: timeZoneSchema.nullable().default(null),
});

export type Preferences = z.infer<typeof preferencesSchema>;

export const readPreferences = (value: unknown): Preferences =>
  preferencesSchema.safeParse(value ?? {}).data ?? { timeZone: null };

export const pickTimeZone = (
  saved: string | null | undefined,
  fromCookie: string | null | undefined,
) =>
  [saved, fromCookie].find(
    (zone): zone is string => timeZoneSchema.safeParse(zone).success,
  ) ?? FALLBACK_TIME_ZONE;
