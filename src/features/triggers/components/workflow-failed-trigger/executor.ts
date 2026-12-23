import { createTriggerExecutor } from "@/features/triggers/lib/pass-through-executor";

export const workflowFailedTriggerExecutor = createTriggerExecutor(
  "workflow-failed-trigger",
);
