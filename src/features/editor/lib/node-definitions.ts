import { AI_NODE_CONFIG } from "@/features/executions/components/ai-node/config";
import { AIRTABLE_CONFIG } from "@/features/executions/components/airtable/config";
import { EMAIL_CONFIG } from "@/features/executions/components/email/config";
import { GITHUB_ISSUE_CONFIG } from "@/features/executions/components/github-issue/config";
import { NOTION_CONFIG } from "@/features/executions/components/notion/config";
import {
  describeSetDataOutputs,
  SET_DATA_CONFIG,
} from "@/features/executions/components/set-data/config";
import { TELEGRAM_CONFIG } from "@/features/executions/components/telegram/config";
import { WAIT_CONFIG } from "@/features/executions/components/wait/config";
import { WEBHOOK_MESSAGE_CONFIG } from "@/features/executions/components/webhook-message/config";
import { NodeType } from "@/generated/prisma/enums";

export type NodeGroup = "trigger" | "logic" | "data" | "ai" | "message" | "app";

export type VariableTemplate = {
  path: string;
  description: string;
  helper?: "json" | "lookup";
  argument?: string;
};

export type NodeDefinition = {
  type: NodeType;
  group: NodeGroup;
  label: string;
  description: string;
  icon: string;
  keywords: string[];
  isApp?: true;
  variableBase?: string;
  outputs: VariableTemplate[];
  describeOutputs?: (data: Record<string, unknown>) => VariableTemplate[];
};

export const NODE_GROUP_LABELS: Record<NodeGroup, string> = {
  trigger: "Triggers",
  logic: "Decisions and waiting",
  data: "Data",
  ai: "AI",
  message: "Messages",
  app: "Work apps",
};

const NODE_DEFINITIONS: NodeDefinition[] = [
  {
    type: NodeType.MANUAL_TRIGGER,
    group: "trigger",
    label: "Manual trigger",
    description: "Runs when you press the run button",
    icon: "cursor",
    keywords: ["click", "button", "start", "test", "run"],
    outputs: [],
  },
  {
    type: NodeType.SCHEDULE_TRIGGER,
    group: "trigger",
    label: "Schedule",
    description: "Runs automatically at set times",
    icon: "schedule",
    keywords: ["cron", "timer", "every", "daily", "weekly", "hour", "start"],
    outputs: [
      { path: "schedule.date", description: "Date of this run, 2026-01-31" },
      { path: "schedule.time", description: "Time of this run, 09:00" },
      { path: "schedule.weekday", description: "Day of the week, Monday" },
      { path: "schedule.timezone", description: "Time zone" },
      {
        path: "schedule.timestamp",
        description: "Exact moment in UTC, for other apps",
      },
    ],
  },
  {
    type: NodeType.WEBHOOK_TRIGGER,
    group: "trigger",
    label: "Webhook",
    description: "Runs when another app calls your link",
    icon: "webhook",
    keywords: ["url", "link", "api", "http", "request", "form", "start"],
    outputs: [
      {
        path: "webhook.body",
        helper: "lookup",
        argument: "name",
        description: "One value you were sent, by name",
      },
      {
        path: "webhook.body",
        helper: "json",
        description: "Everything you were sent, as JSON",
      },
      {
        path: "webhook.query",
        helper: "json",
        description: "Values after the ? in the link, as JSON",
      },
      { path: "webhook.method", description: "How it was sent, such as POST" },
      {
        path: "webhook.headers",
        helper: "json",
        description: "Request headers as JSON, without private ones",
      },
    ],
  },
  {
    type: NodeType.WORKFLOW_FAILED_TRIGGER,
    group: "trigger",
    label: "Workflow failed",
    description: "Runs when another workflow fails",
    icon: "failed",
    keywords: ["error", "alert", "problem", "monitor", "crash", "start"],
    outputs: [
      {
        path: "failure.workflowName",
        description: "The workflow that failed",
      },
      { path: "failure.error", description: "What went wrong" },
      { path: "failure.step", description: "The step that failed" },
      { path: "failure.runUrl", description: "Link to the failed run" },
      { path: "failure.time", description: "When it happened, in UTC" },
    ],
  },
  {
    type: NodeType.TELEGRAM_TRIGGER,
    group: "trigger",
    isApp: true,
    label: "Telegram message",
    description: "Runs when your bot gets a message",
    icon: TELEGRAM_CONFIG.icon,
    keywords: ["chat", "bot", "chatbot", "command", "phone", "start"],
    outputs: [
      { path: "telegram.text", description: "What the person wrote" },
      {
        path: "telegram.chatId",
        description: "The chat. Send your answer to this",
      },
      { path: "telegram.from", description: "Name of the person" },
      {
        path: "telegram.username",
        description: "Their @name, if they have one",
      },
      {
        path: "telegram.command",
        description: "Command without the slash, such as start",
      },
      { path: "telegram.commandText", description: "Text after the command" },
      {
        path: "telegram.kind",
        description: "What was sent, such as text, photo or voice",
      },
      {
        path: "telegram.raw",
        helper: "json",
        description: "Everything Telegram sent, as JSON",
      },
    ],
  },
  {
    type: NodeType.GOOGLE_FORM_TRIGGER,
    group: "trigger",
    isApp: true,
    label: "Google Form",
    description: "Runs when someone submits your form",
    icon: "/logos/googleform.svg",
    keywords: ["survey", "response", "webhook", "start"],
    outputs: [
      { path: "googleForm.formTitle", description: "Form title" },
      {
        path: "googleForm.respondentEmail",
        description: "Respondent email, if the form collects it",
      },
      { path: "googleForm.timestamp", description: "Submission time" },
      {
        path: "googleForm.responses",
        helper: "lookup",
        argument: "Question title",
        description: "One answer, by question title",
      },
      {
        path: "googleForm.responses",
        helper: "json",
        description: "All answers as JSON",
      },
    ],
  },
  {
    type: NodeType.TYPEFORM_TRIGGER,
    group: "trigger",
    isApp: true,
    label: "Typeform",
    description: "Runs when someone finishes your form",
    icon: "/logos/typeform.svg",
    keywords: ["survey", "form", "quiz", "response", "answer", "start"],
    outputs: [
      {
        path: "typeform.answers",
        helper: "lookup",
        argument: "Question title",
        description: "One answer, by question title",
      },
      {
        path: "typeform.answers",
        helper: "json",
        description: "All answers as JSON",
      },
      { path: "typeform.formTitle", description: "Form title" },
      {
        path: "typeform.email",
        description: "Email, if the form asks for one",
      },
      { path: "typeform.score", description: "Score, if the form counts one" },
      { path: "typeform.submittedAt", description: "Submission time" },
      {
        path: "typeform.hidden",
        helper: "json",
        description: "Hidden fields as JSON",
      },
    ],
  },
  {
    type: NodeType.RSS_TRIGGER,
    group: "trigger",
    isApp: true,
    label: "RSS feed",
    description: "Runs when a feed has something new",
    icon: "/logos/rss.svg",
    keywords: ["blog", "news", "podcast", "atom", "website", "post", "start"],
    outputs: [
      { path: "rss.title", description: "Title of the new item" },
      { path: "rss.link", description: "Link to it" },
      {
        path: "rss.summary",
        description: "Short text, up to 1,000 characters",
      },
      {
        path: "rss.content",
        description: "Full text, if the feed has it, otherwise the summary",
      },
      { path: "rss.date", description: "When it was published" },
      { path: "rss.author", description: "Who wrote it, if the feed says so" },
      { path: "rss.feedTitle", description: "Name of the feed" },
    ],
  },
  {
    type: NodeType.STRIPE_TRIGGER,
    group: "trigger",
    isApp: true,
    label: "Stripe",
    description: "Runs when Stripe sends an event",
    icon: "/logos/stripe.svg",
    keywords: ["payment", "webhook", "checkout", "invoice", "start"],
    outputs: [
      { path: "stripe.eventType", description: "Event type" },
      { path: "stripe.price", description: "Price, such as 25.00 USD" },
      { path: "stripe.total", description: "Price as a number, such as 25" },
      {
        path: "stripe.amount",
        description: "Amount as Stripe sends it, such as 2500",
      },
      { path: "stripe.currency", description: "Currency" },
      { path: "stripe.customerId", description: "Customer ID" },
      {
        path: "stripe.raw",
        helper: "json",
        description: "The whole Stripe object as JSON",
      },
    ],
  },
  {
    type: NodeType.SHOPIFY_TRIGGER,
    group: "trigger",
    isApp: true,
    label: "Shopify",
    description: "Runs on new orders, customers and products",
    icon: "/logos/shopify.svg",
    keywords: ["shop", "store", "order", "payment", "ecommerce", "start"],
    outputs: [
      {
        path: "shopify.title",
        description: "Such as Order #1001, or the product's name",
      },
      { path: "shopify.price", description: "Price, such as 49.90 USD" },
      { path: "shopify.total", description: "Price as a number, such as 49.9" },
      { path: "shopify.customerName", description: "Customer's name" },
      { path: "shopify.customerEmail", description: "Customer's email" },
      { path: "shopify.items", description: "What was bought, 2 x T-shirt" },
      { path: "shopify.orderNumber", description: "Order number, #1001" },
      { path: "shopify.url", description: "Link to it in your Shopify admin" },
      { path: "shopify.topic", description: "What happened, orders/create" },
      {
        path: "shopify.raw",
        helper: "json",
        description: "Everything Shopify sent, as JSON",
      },
    ],
  },
  {
    type: NodeType.GITHUB_TRIGGER,
    group: "trigger",
    isApp: true,
    label: "GitHub",
    description: "Runs when something happens in a GitHub repo",
    icon: "github",
    keywords: ["push", "issue", "pull request", "star", "release", "start"],
    outputs: [
      { path: "github.title", description: "Commit, issue or release title" },
      { path: "github.message", description: "Full text or comment" },
      { path: "github.url", description: "Link to it on GitHub" },
      { path: "github.sender", description: "Who did it" },
      { path: "github.repo", description: "Repository, owner/name" },
      { path: "github.branch", description: "Branch, when there is one" },
      { path: "github.event", description: "What happened, such as push" },
      {
        path: "github.action",
        description: "Detail, such as opened or closed",
      },
      { path: "github.number", description: "Issue or pull request number" },
      {
        path: "github.raw",
        helper: "json",
        description: "Everything GitHub sent, as JSON",
      },
    ],
  },
  {
    type: NodeType.GITLAB_TRIGGER,
    group: "trigger",
    isApp: true,
    label: "GitLab",
    description: "Runs when something happens in a GitLab project",
    icon: "/logos/gitlab.svg",
    keywords: ["push", "issue", "merge request", "pipeline", "tag", "start"],
    outputs: [
      { path: "gitlab.title", description: "Commit, issue or request title" },
      { path: "gitlab.message", description: "Full text or comment" },
      { path: "gitlab.url", description: "Link to it on GitLab" },
      { path: "gitlab.sender", description: "Who did it" },
      { path: "gitlab.project", description: "Project, group/name" },
      {
        path: "gitlab.branch",
        description: "Branch or tag, when there is one",
      },
      { path: "gitlab.event", description: "What happened, such as push" },
      { path: "gitlab.action", description: "Detail, such as open or merge" },
      {
        path: "gitlab.status",
        description: "For pipelines: success, failed or canceled",
      },
      { path: "gitlab.number", description: "Issue or merge request number" },
      {
        path: "gitlab.raw",
        helper: "json",
        description: "Everything GitLab sent, as JSON",
      },
    ],
  },
  {
    type: NodeType.HTTP_REQUEST,
    group: "data",
    label: "HTTP Request",
    description: "Call any API or URL",
    icon: "globe",
    keywords: ["api", "fetch", "rest", "webhook", "get", "post", "url"],
    variableBase: "httpResult",
    outputs: [
      {
        path: "httpResponse.data",
        helper: "json",
        description: "Response body as JSON",
      },
      {
        path: "httpResponse.data",
        description: "Response body as text; add .field to read one value",
      },
      { path: "status", description: "HTTP status code" },
      { path: "ok", description: "Whether it worked: true or false" },
      { path: "error", description: "What went wrong, blank if it worked" },
    ],
  },
  {
    type: NodeType.GEMINI,
    group: "ai",
    label: "Gemini",
    description: "Generate text with Google Gemini",
    icon: AI_NODE_CONFIG.GEMINI.icon,
    keywords: ["google", "llm", "prompt", "summarize", "text"],
    variableBase: "geminiResult",
    outputs: [
      {
        path: AI_NODE_CONFIG.GEMINI.outputField,
        description: "Generated text",
      },
    ],
  },
  {
    type: NodeType.OPENAI,
    group: "ai",
    label: "OpenAI",
    description: "Generate text with GPT and other models",
    icon: AI_NODE_CONFIG.OPENAI.icon,
    keywords: [
      "openrouter",
      "gpt",
      "chatgpt",
      "llm",
      "prompt",
      "summarize",
      "text",
    ],
    variableBase: "openAiResult",
    outputs: [
      {
        path: AI_NODE_CONFIG.OPENAI.outputField,
        description: "Generated text",
      },
    ],
  },
  {
    type: NodeType.ANTHROPIC,
    group: "ai",
    label: "Anthropic",
    description: "Generate text with Claude",
    icon: AI_NODE_CONFIG.ANTHROPIC.icon,
    keywords: ["claude", "llm", "prompt", "summarize", "text"],
    variableBase: "anthropicResult",
    outputs: [
      {
        path: AI_NODE_CONFIG.ANTHROPIC.outputField,
        description: "Generated text",
      },
    ],
  },
  {
    type: NodeType.OPENROUTER,
    group: "ai",
    label: "OpenRouter",
    description: "Use any of hundreds of AI models with one key",
    icon: AI_NODE_CONFIG.OPENROUTER.icon,
    keywords: [
      "free",
      "llama",
      "gpt",
      "claude",
      "gemini",
      "llm",
      "prompt",
      "summarize",
      "text",
    ],
    variableBase: "openRouterResult",
    outputs: [
      {
        path: AI_NODE_CONFIG.OPENROUTER.outputField,
        description: "Generated text",
      },
    ],
  },
  {
    type: NodeType.GROQ,
    group: "ai",
    label: "Groq",
    description: "Generate text very fast with open models",
    icon: AI_NODE_CONFIG.GROQ.icon,
    keywords: [
      "fast",
      "llama",
      "gpt-oss",
      "llm",
      "prompt",
      "summarize",
      "text",
    ],
    variableBase: "groqResult",
    outputs: [
      {
        path: AI_NODE_CONFIG.GROQ.outputField,
        description: "Generated text",
      },
    ],
  },
  {
    type: NodeType.MISTRAL,
    group: "ai",
    label: "Mistral",
    description: "Generate text with Mistral models",
    icon: AI_NODE_CONFIG.MISTRAL.icon,
    keywords: ["codestral", "ministral", "llm", "prompt", "summarize", "text"],
    variableBase: "mistralResult",
    outputs: [
      {
        path: AI_NODE_CONFIG.MISTRAL.outputField,
        description: "Generated text",
      },
    ],
  },
  {
    type: NodeType.DEEPSEEK,
    group: "ai",
    label: "DeepSeek",
    description: "Generate text with DeepSeek models",
    icon: AI_NODE_CONFIG.DEEPSEEK.icon,
    keywords: ["reasoning", "chat", "llm", "prompt", "summarize", "text"],
    variableBase: "deepSeekResult",
    outputs: [
      {
        path: AI_NODE_CONFIG.DEEPSEEK.outputField,
        description: "Generated text",
      },
    ],
  },
  {
    type: NodeType.XAI,
    group: "ai",
    label: "xAI",
    description: "Generate text with Grok",
    icon: AI_NODE_CONFIG.XAI.icon,
    keywords: ["grok", "llm", "prompt", "summarize", "text"],
    variableBase: "xaiResult",
    outputs: [
      {
        path: AI_NODE_CONFIG.XAI.outputField,
        description: "Generated text",
      },
    ],
  },
  {
    type: NodeType.DISCORD,
    group: "message",
    label: "Discord",
    description: "Send a message to a Discord channel",
    icon: WEBHOOK_MESSAGE_CONFIG.DISCORD.icon,
    keywords: ["chat", "notify", "message", "webhook"],
    variableBase: "discordResult",
    outputs: [
      {
        path: WEBHOOK_MESSAGE_CONFIG.DISCORD.outputField,
        description: "The message that was sent",
      },
    ],
  },
  {
    type: NodeType.SLACK,
    group: "message",
    label: "Slack",
    description: "Send a message to a Slack channel",
    icon: WEBHOOK_MESSAGE_CONFIG.SLACK.icon,
    keywords: ["chat", "notify", "message", "webhook"],
    variableBase: "slackResult",
    outputs: [
      {
        path: WEBHOOK_MESSAGE_CONFIG.SLACK.outputField,
        description: "The message that was sent",
      },
    ],
  },
  {
    type: NodeType.CONDITION,
    group: "logic",
    label: "Condition",
    description: "Continue only if something is true",
    icon: "split",
    keywords: ["if", "else", "filter", "branch", "only", "check", "yes", "no"],
    variableBase: "check",
    outputs: [
      { path: "matched", description: "Which way it went: yes or no" },
      { path: "result", description: "The same answer as true or false" },
    ],
  },
  {
    type: NodeType.TELEGRAM,
    group: "message",
    label: "Telegram",
    description: "Send a message to a person, group or channel",
    icon: TELEGRAM_CONFIG.icon,
    keywords: ["chat", "notify", "message", "bot", "phone"],
    variableBase: "telegramResult",
    outputs: [
      {
        path: TELEGRAM_CONFIG.outputField,
        description: "The message that was sent",
      },
    ],
  },
  {
    type: NodeType.EMAIL,
    group: "message",
    label: "Email",
    description: "Send an email with Resend",
    icon: EMAIL_CONFIG.icon,
    keywords: ["mail", "resend", "notify", "message", "send"],
    variableBase: "emailResult",
    outputs: [
      { path: EMAIL_CONFIG.outputField, description: "The subject" },
      { path: "emailTo", description: "Who it was sent to" },
    ],
  },
  {
    type: NodeType.SET_DATA,
    group: "data",
    label: "Write text",
    description: "Put text and earlier results together",
    icon: SET_DATA_CONFIG.icon,
    keywords: ["set", "data", "compose", "report", "format", "fields", "note"],
    variableBase: "note",
    outputs: [
      { path: SET_DATA_CONFIG.textField, description: "The text you wrote" },
    ],
    describeOutputs: describeSetDataOutputs,
  },
  {
    type: NodeType.WAIT,
    group: "logic",
    label: "Wait",
    description: "Pause for a few seconds before going on",
    icon: WAIT_CONFIG.icon,
    keywords: ["delay", "pause", "sleep", "timer", "seconds"],
    variableBase: "wait",
    outputs: [
      { path: WAIT_CONFIG.outputField, description: "How long it waited" },
    ],
  },
  {
    type: NodeType.GITHUB_ISSUE,
    group: "app",
    label: "GitHub issue",
    description: "Create an issue in one of your repositories",
    icon: GITHUB_ISSUE_CONFIG.icon,
    keywords: ["bug", "ticket", "task", "repo", "code"],
    variableBase: "issue",
    outputs: [
      { path: "issueUrl", description: "Link to the issue" },
      { path: "issueNumber", description: "Its number, such as 42" },
      { path: "issueTitle", description: "Its title" },
      { path: "issueRepo", description: "Repository, owner/name" },
    ],
  },
  {
    type: NodeType.NOTION,
    group: "app",
    label: "Notion",
    description: "Add a page to a database",
    icon: NOTION_CONFIG.icon,
    keywords: ["database", "docs", "notes", "table", "task"],
    variableBase: "notionPage",
    outputs: [
      { path: "pageUrl", description: "Link to the page" },
      { path: "pageTitle", description: "Its name" },
      { path: "pageId", description: "Its ID, for other apps" },
    ],
  },
  {
    type: NodeType.AIRTABLE,
    group: "app",
    label: "Airtable",
    description: "Add a record to a table",
    icon: AIRTABLE_CONFIG.icon,
    keywords: ["database", "spreadsheet", "row", "base", "table"],
    variableBase: "airtableRecord",
    outputs: [
      { path: "recordUrl", description: "Link to the record" },
      { path: "recordId", description: "Its ID, for other apps" },
    ],
  },
];

const definitionsByType = new Map<string, NodeDefinition>(
  NODE_DEFINITIONS.map((definition) => [definition.type, definition]),
);

export const nodeDefinitions: readonly NodeDefinition[] = NODE_DEFINITIONS;

export const getNodeDefinition = (type: string | undefined | null) =>
  type ? definitionsByType.get(type) : undefined;

export const getNodeLabel = (type: string | undefined | null) =>
  getNodeDefinition(type)?.label ?? "Step";

export const isTriggerType = (type: string | undefined | null) =>
  getNodeDefinition(type)?.group === "trigger";
