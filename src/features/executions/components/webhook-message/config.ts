import { NodeType } from "@/generated/prisma/enums";

export const WEBHOOK_MESSAGE_NODE_TYPES = [
  NodeType.DISCORD,
  NodeType.SLACK,
] as const;

export type WebhookMessageNodeType =
  (typeof WEBHOOK_MESSAGE_NODE_TYPES)[number];

export const WEBHOOK_MESSAGE_CONFIG = {
  [NodeType.DISCORD]: {
    name: "Discord",
    credentialLabel: "Discord webhook",
    contentMax: 2_000,
    outputField: "discordMessageContent",
    hasUsername: true,
    icon: "/logos/discord.svg",
    setupSteps: [
      "In Discord, open your channel's settings, then Integrations, Webhooks",
      "Create a webhook and copy its URL",
      "Add that URL here",
    ],
  },
  [NodeType.SLACK]: {
    name: "Slack",
    credentialLabel: "Slack webhook",
    contentMax: 4_000,
    outputField: "slackMessageContent",
    hasUsername: false,
    icon: "/logos/slack.svg",
    setupSteps: [
      "Open api.slack.com/apps and create an app for your workspace",
      "Turn on Incoming Webhooks and add one to your channel",
      "Copy the webhook URL and add it here",
    ],
  },
} as const;

export const isWebhookMessageNodeType = (
  value: string,
): value is WebhookMessageNodeType =>
  WEBHOOK_MESSAGE_NODE_TYPES.some((nodeType) => nodeType === value);
