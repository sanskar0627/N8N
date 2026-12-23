import { NonRetriableError } from "inngest";
import { githubTriggerExecutor } from "@/features/triggers/components/github-trigger/executor";
import { googleFormTriggerExecutor } from "@/features/triggers/components/google-form-trigger/executor";
import { manualTriggerExecutor } from "@/features/triggers/components/manual-trigger/executor";
import { scheduleTriggerExecutor } from "@/features/triggers/components/schedule-trigger/executor";
import { stripeTriggerExecutor } from "@/features/triggers/components/stripe-trigger/executor";
import { webhookTriggerExecutor } from "@/features/triggers/components/webhook-trigger/executor";
import { NodeType } from "@/generated/prisma/enums";
import { anthropicExecutor } from "../components/anthropic/executor";
import { conditionExecutor } from "../components/condition/executor";
import { discordExecutor } from "../components/discord/executor";
import { emailExecutor } from "../components/email/executor";
import { geminiExecutor } from "../components/gemini/executor";
import { httpRequestExecutor } from "../components/http-request/executor";
import { openaiExecutor } from "../components/openai/executor";
import { slackExecutor } from "../components/slack/executor";
import { telegramExecutor } from "../components/telegram/executor";
import type { NodeExecutor } from "../types";

export const executorRegistry: Record<NodeType, NodeExecutor> = {
  [NodeType.MANUAL_TRIGGER]: manualTriggerExecutor,
  [NodeType.INITIAL]: manualTriggerExecutor,
  [NodeType.HTTP_REQUEST]: httpRequestExecutor,
  [NodeType.GOOGLE_FORM_TRIGGER]: googleFormTriggerExecutor,
  [NodeType.STRIPE_TRIGGER]: stripeTriggerExecutor,
  [NodeType.GEMINI]: geminiExecutor,
  [NodeType.OPENAI]: openaiExecutor,
  [NodeType.ANTHROPIC]: anthropicExecutor,
  [NodeType.DISCORD]: discordExecutor,
  [NodeType.SLACK]: slackExecutor,
  [NodeType.WEBHOOK_TRIGGER]: webhookTriggerExecutor,
  [NodeType.SCHEDULE_TRIGGER]: scheduleTriggerExecutor,
  [NodeType.GITHUB_TRIGGER]: githubTriggerExecutor,
  [NodeType.CONDITION]: conditionExecutor,
  [NodeType.TELEGRAM]: telegramExecutor,
  [NodeType.EMAIL]: emailExecutor,
};

export const getExecutor = (type: NodeType): NodeExecutor => {
  if (!Object.hasOwn(executorRegistry, type)) {
    throw new NonRetriableError(`No executor found for type ${type}`);
  }
  return executorRegistry[type];
};
