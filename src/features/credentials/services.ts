import { getNodeDefinition } from "@/features/editor/lib/node-definitions";
import { CredentialType, NodeType } from "@/generated/prisma/enums";
import type { SupportedCredentialType } from "./config";

export type CredentialService = {
  type: SupportedCredentialType;
  name: string;
  benefit: string;
  keywords: string[];
};

export type CredentialServiceGroup = {
  title: string;
  services: CredentialService[];
};

export const CREDENTIAL_SERVICE_GROUPS: CredentialServiceGroup[] = [
  {
    title: "AI",
    services: [
      {
        type: CredentialType.OPENROUTER,
        name: "OpenRouter",
        benefit: "Hundreds of models with one key",
        keywords: ["openai", "gpt", "chatgpt", "llama", "llm", "free"],
      },
      {
        type: CredentialType.ANTHROPIC,
        name: "Anthropic",
        benefit: "Write and summarize text with Claude",
        keywords: ["llm"],
      },
      {
        type: CredentialType.GEMINI,
        name: "Google Gemini",
        benefit: "Write and summarize text with Gemini",
        keywords: ["llm", "ai studio"],
      },
      {
        type: CredentialType.OPENAI,
        name: "OpenAI",
        benefit: "GPT models with your own account",
        keywords: ["gpt", "chatgpt", "llm"],
      },
      {
        type: CredentialType.GROQ,
        name: "Groq",
        benefit: "Very fast answers from open models",
        keywords: ["llama", "llm", "fast"],
      },
      {
        type: CredentialType.MISTRAL,
        name: "Mistral",
        benefit: "Mistral and Codestral models",
        keywords: ["codestral", "llm"],
      },
      {
        type: CredentialType.DEEPSEEK,
        name: "DeepSeek",
        benefit: "DeepSeek chat and reasoning models",
        keywords: ["llm", "reasoning"],
      },
      {
        type: CredentialType.XAI,
        name: "xAI",
        benefit: "Grok models",
        keywords: ["grok", "llm"],
      },
    ],
  },
  {
    title: "Messages",
    services: [
      {
        type: CredentialType.DISCORD,
        name: "Discord",
        benefit: "Post messages to a Discord channel",
        keywords: ["chat", "webhook"],
      },
      {
        type: CredentialType.SLACK,
        name: "Slack",
        benefit: "Post messages to a Slack channel",
        keywords: ["chat", "webhook"],
      },
      {
        type: CredentialType.TELEGRAM,
        name: "Telegram",
        benefit: "Message people, groups and channels",
        keywords: ["chat", "bot", "phone"],
      },
    ],
  },
  {
    title: "Email",
    services: [
      {
        type: CredentialType.RESEND,
        name: "Resend",
        benefit: "Send emails from your workflows",
        keywords: ["mail"],
      },
    ],
  },
  {
    title: "Work apps",
    services: [
      {
        type: CredentialType.NOTION,
        name: "Notion",
        benefit: "Add pages to a Notion database",
        keywords: ["docs", "database", "notes"],
      },
      {
        type: CredentialType.GITHUB,
        name: "GitHub",
        benefit: "Create issues in your repositories",
        keywords: ["code", "issue"],
      },
      {
        type: CredentialType.AIRTABLE,
        name: "Airtable",
        benefit: "Add records to an Airtable table",
        keywords: ["table", "spreadsheet", "database"],
      },
    ],
  },
];

export type KeylessService = {
  type: NodeType;
  name: string;
  benefit: string;
};

export const KEYLESS_SERVICES: KeylessService[] = [
  {
    type: NodeType.WEBHOOK_TRIGGER,
    name: "Webhook",
    benefit: "Calls from any other app",
  },
  {
    type: NodeType.SCHEDULE_TRIGGER,
    name: "Schedule",
    benefit: "Set times and days",
  },
  {
    type: NodeType.GITHUB_TRIGGER,
    name: "GitHub",
    benefit: "Pushes, issues and releases",
  },
  {
    type: NodeType.GITLAB_TRIGGER,
    name: "GitLab",
    benefit: "Pushes, merge requests and pipelines",
  },
  {
    type: NodeType.GOOGLE_FORM_TRIGGER,
    name: "Google Forms",
    benefit: "New form answers",
  },
  {
    type: NodeType.TYPEFORM_TRIGGER,
    name: "Typeform",
    benefit: "New form answers",
  },
  {
    type: NodeType.STRIPE_TRIGGER,
    name: "Stripe",
    benefit: "Payments and other events",
  },
  {
    type: NodeType.SHOPIFY_TRIGGER,
    name: "Shopify",
    benefit: "New orders, customers and products",
  },
  {
    type: NodeType.RSS_TRIGGER,
    name: "RSS feed",
    benefit: "New posts from any website",
  },
  {
    type: NodeType.HTTP_REQUEST,
    name: "HTTP Request",
    benefit: "Any API or web address",
  },
];

const includesText = (values: string[], search: string) =>
  values.some((value) => value.toLowerCase().includes(search));

type NamedCredential = { type: string; name: string };

export type ServiceWithCredentials<T extends NamedCredential> =
  CredentialService & { credentials: T[]; savedCount: number };

export const findServices = <T extends NamedCredential>(
  credentials: T[],
  rawSearch = "",
) => {
  const search = rawSearch.trim().toLowerCase();

  const withCredentials = (
    service: CredentialService,
    groupTitle: string,
  ): ServiceWithCredentials<T>[] => {
    const saved = credentials.filter(({ type }) => type === service.type);
    const isServiceMatch = includesText(
      [service.name, service.benefit, groupTitle, ...service.keywords],
      search,
    );
    const matching = isServiceMatch
      ? saved
      : saved.filter(({ name }) => includesText([name], search));

    return isServiceMatch || matching.length > 0
      ? [{ ...service, credentials: matching, savedCount: saved.length }]
      : [];
  };

  return {
    groups: CREDENTIAL_SERVICE_GROUPS.map(({ title, services }) => ({
      title,
      services: services.flatMap((service) => withCredentials(service, title)),
    })).filter(({ services }) => services.length > 0),
    keyless: KEYLESS_SERVICES.filter(({ type, name, benefit }) =>
      includesText(
        [name, benefit, ...(getNodeDefinition(type)?.keywords ?? [])],
        search,
      ),
    ),
  };
};
