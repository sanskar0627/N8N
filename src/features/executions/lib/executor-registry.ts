import { NonRetriableError } from "inngest";
import { githubTriggerExecutor } from "@/features/triggers/components/github-trigger/executor";
import { gitlabTriggerExecutor } from "@/features/triggers/components/gitlab-trigger/executor";
import { googleFormTriggerExecutor } from "@/features/triggers/components/google-form-trigger/executor";
import { manualTriggerExecutor } from "@/features/triggers/components/manual-trigger/executor";
import { rssTriggerExecutor } from "@/features/triggers/components/rss-trigger/executor";
import { scheduleTriggerExecutor } from "@/features/triggers/components/schedule-trigger/executor";
import { shopifyTriggerExecutor } from "@/features/triggers/components/shopify-trigger/executor";
import { stripeTriggerExecutor } from "@/features/triggers/components/stripe-trigger/executor";
import { telegramTriggerExecutor } from "@/features/triggers/components/telegram-trigger/executor";
import { typeformTriggerExecutor } from "@/features/triggers/components/typeform-trigger/executor";
import { webhookTriggerExecutor } from "@/features/triggers/components/webhook-trigger/executor";
import { workflowFailedTriggerExecutor } from "@/features/triggers/components/workflow-failed-trigger/executor";
import { NodeType } from "@/generated/prisma/enums";
import { aiExecutors } from "../components/ai-node/executor";
import { airtableExecutor } from "../components/airtable/executor";
import { conditionExecutor } from "../components/condition/executor";
import { discordExecutor } from "../components/discord/executor";
import { emailExecutor } from "../components/email/executor";
import { githubIssueExecutor } from "../components/github-issue/executor";
import { httpRequestExecutor } from "../components/http-request/executor";
import { notionExecutor } from "../components/notion/executor";
import { setDataExecutor } from "../components/set-data/executor";
import { slackExecutor } from "../components/slack/executor";
import { telegramExecutor } from "../components/telegram/executor";
import { waitExecutor } from "../components/wait/executor";
import type { NodeExecutor } from "../types";

export const executorRegistry: Record<NodeType, NodeExecutor> = {
  [NodeType.MANUAL_TRIGGER]: manualTriggerExecutor,
  [NodeType.INITIAL]: manualTriggerExecutor,
  ...aiExecutors,
  [NodeType.HTTP_REQUEST]: httpRequestExecutor,
  [NodeType.GOOGLE_FORM_TRIGGER]: googleFormTriggerExecutor,
  [NodeType.STRIPE_TRIGGER]: stripeTriggerExecutor,
  [NodeType.DISCORD]: discordExecutor,
  [NodeType.SLACK]: slackExecutor,
  [NodeType.WEBHOOK_TRIGGER]: webhookTriggerExecutor,
  [NodeType.SCHEDULE_TRIGGER]: scheduleTriggerExecutor,
  [NodeType.GITHUB_TRIGGER]: githubTriggerExecutor,
  [NodeType.CONDITION]: conditionExecutor,
  [NodeType.TELEGRAM]: telegramExecutor,
  [NodeType.EMAIL]: emailExecutor,
  [NodeType.TELEGRAM_TRIGGER]: telegramTriggerExecutor,
  [NodeType.RSS_TRIGGER]: rssTriggerExecutor,
  [NodeType.GITLAB_TRIGGER]: gitlabTriggerExecutor,
  [NodeType.SHOPIFY_TRIGGER]: shopifyTriggerExecutor,
  [NodeType.TYPEFORM_TRIGGER]: typeformTriggerExecutor,
  [NodeType.WORKFLOW_FAILED_TRIGGER]: workflowFailedTriggerExecutor,
  [NodeType.SET_DATA]: setDataExecutor,
  [NodeType.WAIT]: waitExecutor,
  [NodeType.GITHUB_ISSUE]: githubIssueExecutor,
  [NodeType.NOTION]: notionExecutor,
  [NodeType.AIRTABLE]: airtableExecutor,
};

export const getExecutor = (type: NodeType): NodeExecutor => {
  if (!Object.hasOwn(executorRegistry, type)) {
    throw new NonRetriableError(`No executor found for type ${type}`);
  }
  return executorRegistry[type];
};
