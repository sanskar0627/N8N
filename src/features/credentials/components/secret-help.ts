import type { SupportedCredentialType } from "../config";

type SecretHelp = {
  label: string;
  steps: string;
  linkLabel: string;
  url: string;
};

const SECRET_HELP: Record<SupportedCredentialType, SecretHelp> = {
  OPENROUTER: {
    label: "API key",
    steps: "Sign in to OpenRouter, press Create key and copy it.",
    linkLabel: "Open OpenRouter keys",
    url: "https://openrouter.ai/settings/keys",
  },
  ANTHROPIC: {
    label: "API key",
    steps: "Sign in to the Claude Console, press Create key and copy it.",
    linkLabel: "Open Anthropic API keys",
    url: "https://platform.claude.com/keys/api-keys",
  },
  GEMINI: {
    label: "API key",
    steps: "Sign in to Google AI Studio, press Create API key and copy it.",
    linkLabel: "Open Google AI Studio",
    url: "https://aistudio.google.com/apikey",
  },
  DISCORD: {
    label: "Webhook URL",
    steps:
      "In Discord, open the channel's settings, then Integrations, then Webhooks. Create one and copy its URL.",
    linkLabel: "Open Discord's guide",
    url: "https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks",
  },
  SLACK: {
    label: "Webhook URL",
    steps:
      "Open your Slack app, or create one. Turn on Incoming Webhooks, add one for your channel and copy its URL.",
    linkLabel: "Open your Slack apps",
    url: "https://api.slack.com/apps",
  },
  TELEGRAM: {
    label: "Bot token",
    steps:
      "Message @BotFather in Telegram, send /newbot, follow the questions and copy the token.",
    linkLabel: "Open @BotFather",
    url: "https://t.me/BotFather",
  },
  RESEND: {
    label: "API key",
    steps: "Sign in to Resend, press Create API key and copy it.",
    linkLabel: "Open Resend API keys",
    url: "https://resend.com/api-keys",
  },
  OPENAI: {
    label: "API key",
    steps: "Sign in to OpenAI, press Create new secret key and copy it.",
    linkLabel: "Open OpenAI API keys",
    url: "https://platform.openai.com/api-keys",
  },
  GROQ: {
    label: "API key",
    steps: "Sign in to Groq, press Create API Key and copy it.",
    linkLabel: "Open Groq keys",
    url: "https://console.groq.com/keys",
  },
  MISTRAL: {
    label: "API key",
    steps: "Sign in to Mistral, press Create new key and copy it.",
    linkLabel: "Open Mistral API keys",
    url: "https://console.mistral.ai/api-keys",
  },
  DEEPSEEK: {
    label: "API key",
    steps: "Sign in to DeepSeek, press Create new API key and copy it.",
    linkLabel: "Open DeepSeek API keys",
    url: "https://platform.deepseek.com/api_keys",
  },
  XAI: {
    label: "API key",
    steps: "Sign in to the xAI console, press Create API key and copy it.",
    linkLabel: "Open the xAI console",
    url: "https://console.x.ai",
  },
  NOTION: {
    label: "API token",
    steps:
      "Create an internal connection and copy its token. Then open your database in Notion, press •••, Connections, and add it.",
    linkLabel: "Open Notion connections",
    url: "https://app.notion.com/developers/connections",
  },
  GITHUB: {
    label: "Access token",
    steps:
      "Create a fine-grained token, choose your repositories and allow Issues: read and write.",
    linkLabel: "Open GitHub tokens",
    url: "https://github.com/settings/personal-access-tokens",
  },
  AIRTABLE: {
    label: "Access token",
    steps:
      "Create a token with the scopes data.records:write and schema.bases:read, and give it access to your base.",
    linkLabel: "Open Airtable tokens",
    url: "https://airtable.com/create/tokens",
  },
};

export const getSecretHelp = (type: SupportedCredentialType) =>
  SECRET_HELP[type];
