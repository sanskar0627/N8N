import { createTriggerExecutor } from "@/features/triggers/lib/pass-through-executor";

export const telegramTriggerExecutor =
  createTriggerExecutor("telegram-trigger");
