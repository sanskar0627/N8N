import { createTriggerExecutor } from "@/features/triggers/lib/pass-through-executor";

export const scheduleTriggerExecutor =
  createTriggerExecutor("schedule-trigger");
