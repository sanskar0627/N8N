import {
  isAiNodeType,
  resolveAiProvider,
} from "@/features/executions/components/ai-node/config";
import { CredentialType, NodeType } from "@/generated/prisma/enums";

export const CREDENTIAL_TYPES = [
  CredentialType.OPENROUTER,
  CredentialType.ANTHROPIC,
  CredentialType.GEMINI,
  CredentialType.DISCORD,
  CredentialType.SLACK,
  CredentialType.TELEGRAM,
  CredentialType.RESEND,
  CredentialType.OPENAI,
  CredentialType.GROQ,
  CredentialType.MISTRAL,
  CredentialType.DEEPSEEK,
  CredentialType.XAI,
  CredentialType.NOTION,
  CredentialType.GITHUB,
  CredentialType.AIRTABLE,
] as const;

export const CREDENTIAL_CONFIG = {
  [CredentialType.OPENROUTER]: {
    label: "OpenRouter",
    description: "One key for hundreds of AI models",
    placeholder: "sk-or-v1-...",
    icon: "/logos/openrouter.svg",
  },
  [CredentialType.ANTHROPIC]: {
    label: "Anthropic",
    description: "Used by Anthropic steps",
    placeholder: "sk-ant-...",
    icon: "/logos/anthropic.svg",
  },
  [CredentialType.GEMINI]: {
    label: "Google Gemini",
    description: "Used by Gemini steps",
    placeholder: "AIza...",
    icon: "/logos/gemini.svg",
  },
  [CredentialType.DISCORD]: {
    label: "Discord",
    description: "Webhook URL used by Discord steps",
    placeholder: "https://discord.com/api/webhooks/...",
    icon: "/logos/discord.svg",
  },
  [CredentialType.SLACK]: {
    label: "Slack",
    description: "Webhook URL used by Slack steps",
    placeholder: "https://hooks.slack.com/services/...",
    icon: "/logos/slack.svg",
  },
  [CredentialType.TELEGRAM]: {
    label: "Telegram",
    description: "Bot token used by Telegram steps and triggers",
    placeholder: "123456789:AA...",
    icon: "/logos/telegram.svg",
  },
  [CredentialType.RESEND]: {
    label: "Resend (email)",
    description: "API key used by Email steps",
    placeholder: "re_...",
    icon: "/logos/resend.svg",
  },
  [CredentialType.OPENAI]: {
    label: "OpenAI",
    description: "Use GPT models with your own OpenAI account",
    placeholder: "sk-...",
    icon: "/logos/openai.svg",
  },
  [CredentialType.GROQ]: {
    label: "Groq",
    description: "Very fast open models",
    placeholder: "gsk_...",
    icon: "/logos/groq.svg",
  },
  [CredentialType.MISTRAL]: {
    label: "Mistral",
    description: "Mistral and Codestral models",
    placeholder: "...",
    icon: "/logos/mistral.svg",
  },
  [CredentialType.DEEPSEEK]: {
    label: "DeepSeek",
    description: "DeepSeek chat and reasoning models",
    placeholder: "sk-...",
    icon: "/logos/deepseek.svg",
  },
  [CredentialType.XAI]: {
    label: "xAI",
    description: "Grok models",
    placeholder: "xai-...",
    icon: "/logos/xai.svg",
  },
  [CredentialType.NOTION]: {
    label: "Notion",
    description: "Add pages to a Notion database",
    placeholder: "ntn_...",
    icon: "/logos/notion.svg",
  },
  [CredentialType.GITHUB]: {
    label: "GitHub",
    description: "Create issues in your repositories",
    placeholder: "github_pat_...",
    icon: "/logos/github.svg",
  },
  [CredentialType.AIRTABLE]: {
    label: "Airtable",
    description: "Add records to an Airtable table",
    placeholder: "pat...",
    icon: "/logos/airtable.svg",
  },
} as const;

export const AI_NODE_CREDENTIAL_TYPES = {
  [NodeType.OPENAI]: CredentialType.OPENROUTER,
  [NodeType.ANTHROPIC]: CredentialType.ANTHROPIC,
  [NodeType.GEMINI]: CredentialType.GEMINI,
  [NodeType.OPENROUTER]: CredentialType.OPENROUTER,
  [NodeType.GROQ]: CredentialType.GROQ,
  [NodeType.MISTRAL]: CredentialType.MISTRAL,
  [NodeType.DEEPSEEK]: CredentialType.DEEPSEEK,
  [NodeType.XAI]: CredentialType.XAI,
} as const;

export const WEBHOOK_NODE_CREDENTIAL_TYPES = {
  [NodeType.DISCORD]: CredentialType.DISCORD,
  [NodeType.SLACK]: CredentialType.SLACK,
} as const;

export const SERVICE_NODE_CREDENTIAL_TYPES = {
  [NodeType.TELEGRAM]: CredentialType.TELEGRAM,
  [NodeType.EMAIL]: CredentialType.RESEND,
  [NodeType.GITHUB_ISSUE]: CredentialType.GITHUB,
  [NodeType.NOTION]: CredentialType.NOTION,
  [NodeType.AIRTABLE]: CredentialType.AIRTABLE,
} as const;

export const SERVICE_NODE_SECRET_FIELDS = {
  [NodeType.TELEGRAM]: "botToken",
  [NodeType.EMAIL]: "apiKey",
  [NodeType.GITHUB_ISSUE]: "accessToken",
  [NodeType.NOTION]: "accessToken",
  [NodeType.AIRTABLE]: "accessToken",
} as const;

export const TRIGGER_NODE_CREDENTIAL_TYPES = {
  [NodeType.TELEGRAM_TRIGGER]: CredentialType.TELEGRAM,
} as const;

export const NODE_CREDENTIAL_TYPES = {
  ...AI_NODE_CREDENTIAL_TYPES,
  ...WEBHOOK_NODE_CREDENTIAL_TYPES,
  ...SERVICE_NODE_CREDENTIAL_TYPES,
  ...TRIGGER_NODE_CREDENTIAL_TYPES,
} as const;

export type SupportedCredentialType = (typeof CREDENTIAL_TYPES)[number];
export type CredentialNodeType = keyof typeof NODE_CREDENTIAL_TYPES;

export const isCredentialNodeType = (
  value: string,
): value is CredentialNodeType => Object.hasOwn(NODE_CREDENTIAL_TYPES, value);

export const isServiceNodeType = (
  value: string,
): value is keyof typeof SERVICE_NODE_SECRET_FIELDS =>
  Object.hasOwn(SERVICE_NODE_SECRET_FIELDS, value);

export const getCredentialTypeForNode = (
  nodeType: CredentialNodeType,
  data?: Record<string, unknown>,
): SupportedCredentialType =>
  (isAiNodeType(nodeType) && resolveAiProvider(nodeType, data)) ||
  NODE_CREDENTIAL_TYPES[nodeType];
