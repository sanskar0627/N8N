import type { SupportedCredentialType } from "../config";

const SECRET_HELP: Record<
  SupportedCredentialType,
  { label: string; where: string }
> = {
  OPENROUTER: {
    label: "API key",
    where: "Create one at openrouter.ai under Keys.",
  },
  ANTHROPIC: {
    label: "API key",
    where: "Create one in the Anthropic Console under API keys.",
  },
  GEMINI: {
    label: "API key",
    where: "Create one in Google AI Studio under Get API key.",
  },
  DISCORD: {
    label: "Webhook URL",
    where: "In Discord, open Channel settings, then Integrations, Webhooks.",
  },
  SLACK: {
    label: "Webhook URL",
    where: "In your Slack app's settings, open Incoming Webhooks.",
  },
  TELEGRAM: {
    label: "Bot token",
    where: "In Telegram, message @BotFather, send /newbot and copy the token.",
  },
  RESEND: {
    label: "API key",
    where: "In Resend, open API Keys and create a key with sending access.",
  },
};

export const getSecretHelp = (type: SupportedCredentialType) =>
  SECRET_HELP[type];
