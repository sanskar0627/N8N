import { AI_PROVIDERS, isAiProviderId } from "@/features/ai/providers";
import type { SupportedCredentialType } from "@/features/credentials/config";
import { AIRTABLE_CONFIG } from "@/features/executions/components/airtable/config";
import { EMAIL_CONFIG } from "@/features/executions/components/email/config";
import { GITHUB_ISSUE_CONFIG } from "@/features/executions/components/github-issue/config";
import { NOTION_CONFIG } from "@/features/executions/components/notion/config";
import { TELEGRAM_CONFIG } from "@/features/executions/components/telegram/config";
import { WEBHOOK_MESSAGE_CONFIG } from "@/features/executions/components/webhook-message/config";
import { GITHUB_EVENT_CHOICES } from "@/features/triggers/components/github-trigger/events";
import { GITLAB_EVENT_CHOICES } from "@/features/triggers/components/gitlab-trigger/events";
import { SHOPIFY_TOPICS } from "@/features/triggers/components/shopify-trigger/topics";
import { NodeType } from "@/generated/prisma/enums";

const NOTION_STEPS = [
  "Open app.notion.com/developers/connections and create a new connection for your workspace. If Notion asks how it signs in, choose API token",
  "Open the Configuration tab of the connection, copy the API token and add it here",
  NOTION_CONFIG.setupSteps[3],
];

const SETUP_STEPS: Partial<Record<SupportedCredentialType, readonly string[]>> =
  {
    SLACK: WEBHOOK_MESSAGE_CONFIG.SLACK.setupSteps,
    DISCORD: WEBHOOK_MESSAGE_CONFIG.DISCORD.setupSteps,
    TELEGRAM: TELEGRAM_CONFIG.setupSteps,
    RESEND: EMAIL_CONFIG.setupSteps,
    NOTION: NOTION_STEPS,
    AIRTABLE: AIRTABLE_CONFIG.setupSteps,
    GITHUB: GITHUB_ISSUE_CONFIG.setupSteps,
  };

const inM9m = (step: string) =>
  step.replace(/\badd (it|that URL) here\b/i, "add $1 in M9M");

export const getKeySteps = (credential: SupportedCredentialType) =>
  (isAiProviderId(credential)
    ? AI_PROVIDERS[credential].setupSteps
    : (SETUP_STEPS[credential] ?? [])
  ).map(inM9m);

type EventChoice = { id: string; label: string; description: string };

const EVENT_CHOICES: Partial<Record<NodeType, readonly EventChoice[]>> = {
  [NodeType.GITHUB_TRIGGER]: GITHUB_EVENT_CHOICES,
  [NodeType.GITLAB_TRIGGER]: GITLAB_EVENT_CHOICES,
  [NodeType.SHOPIFY_TRIGGER]: SHOPIFY_TOPICS,
};

export const getEventChoices = (type: NodeType) => EVENT_CHOICES[type] ?? [];
