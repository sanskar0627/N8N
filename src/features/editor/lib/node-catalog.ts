import { isCredentialNodeType } from "@/features/credentials/config";
import { AI_NODE_CONFIG } from "@/features/executions/components/ai-node/config";
import {
  getConditionProblem,
  summarizeCondition,
} from "@/features/executions/components/condition/config";
import { EMAIL_CONFIG } from "@/features/executions/components/email/config";
import { TELEGRAM_CONFIG } from "@/features/executions/components/telegram/config";
import { WEBHOOK_MESSAGE_CONFIG } from "@/features/executions/components/webhook-message/config";
import {
  describeGithubEvents,
  readGithubEvents,
} from "@/features/triggers/components/github-trigger/events";
import { describeRule } from "@/features/triggers/components/schedule-trigger/describe";
import { readSchedule } from "@/features/triggers/components/schedule-trigger/schema";
import { hasStoredSecret } from "@/features/workflows/lib/stored-secret";
import { NodeType } from "@/generated/prisma/enums";

export type NodeGroup = "trigger" | "logic" | "data" | "ai" | "message";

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
  variableBase?: string;
  outputs: VariableTemplate[];
};

export const NODE_GROUP_LABELS: Record<NodeGroup, string> = {
  trigger: "Triggers",
  logic: "Decisions",
  data: "Data",
  ai: "AI",
  message: "Messages",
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
    type: NodeType.GITHUB_TRIGGER,
    group: "trigger",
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
    type: NodeType.GOOGLE_FORM_TRIGGER,
    group: "trigger",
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
    type: NodeType.STRIPE_TRIGGER,
    group: "trigger",
    label: "Stripe",
    description: "Runs when Stripe sends an event",
    icon: "/logos/stripe.svg",
    keywords: ["payment", "webhook", "checkout", "invoice", "start"],
    outputs: [
      { path: "stripe.eventType", description: "Event type" },
      { path: "stripe.amount", description: "Amount, in the smallest unit" },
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
    description: "Generate text with OpenAI and other models via OpenRouter",
    icon: AI_NODE_CONFIG.OPENAI.icon,
    keywords: ["openrouter", "gpt", "llm", "prompt", "summarize", "text"],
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

const isMissingCredential = (type: string, data: Record<string, unknown>) =>
  isCredentialNodeType(type) &&
  !text(data.credentialId) &&
  !hasStoredSecret(data);

const getEmptyHeader = (headers: unknown): string | undefined =>
  Array.isArray(headers)
    ? headers.find((header) => text(header?.key) && !text(header?.value))?.key
    : undefined;

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

export const getSetupProblem = (
  type: string | undefined | null,
  data: Record<string, unknown> | undefined,
): string | null => {
  const definition = getNodeDefinition(type);
  if (!definition || definition.group === "trigger") return null;

  const values = data ?? {};
  switch (definition.group) {
    case "data":
      if (!text(values.endpoint)) return "Add a URL";
      if (!text(values.method)) return "Choose a method";
      if (getEmptyHeader(values.headers)) {
        return `Add a value for the ${getEmptyHeader(values.headers)} header`;
      }
      break;
    case "ai":
      if (!text(values.userPrompt)) return "Add a prompt";
      break;
    case "logic": {
      const problem = getConditionProblem(values.rules);
      if (problem) return problem;
      break;
    }
    case "message":
      if (definition.type === NodeType.TELEGRAM) {
        if (!text(values.chatId)) return "Choose a chat";
      }
      if (definition.type === NodeType.EMAIL) {
        if (!text(values.to)) return "Add who to send it to";
        if (!text(values.subject)) return "Add a subject";
      }
      if (!text(values.content)) return "Add a message";
      break;
  }

  if (!text(values.variableName)) return "Add a variable name";
  return isMissingCredential(definition.type, values)
    ? "Add a credential"
    : null;
};

export const lowerFirst = (value: string) =>
  value.charAt(0).toLowerCase() + value.slice(1);

export const getNodeSummary = (
  type: string | undefined | null,
  data: Record<string, unknown> | undefined,
): string => {
  const definition = getNodeDefinition(type);
  if (!definition) return "";
  const values = data ?? {};

  switch (definition.type) {
    case NodeType.MANUAL_TRIGGER:
      return "On click";
    case NodeType.GOOGLE_FORM_TRIGGER:
      return "On form submit";
    case NodeType.STRIPE_TRIGGER: {
      const events = Array.isArray(values.allowedEventTypes)
        ? values.allowedEventTypes
        : [];
      if (events.length === 0) return "On any event";
      return events.length === 1
        ? String(events[0])
        : `${events.length} events`;
    }
    case NodeType.WEBHOOK_TRIGGER:
      return "When your link is called";
    case NodeType.GITHUB_TRIGGER:
      return typeof values.connectedAt === "string"
        ? describeGithubEvents(readGithubEvents(values.events))
        : "Waiting for GitHub";
    case NodeType.SCHEDULE_TRIGGER: {
      const schedule = readSchedule(values.schedule);
      return schedule ? describeRule(schedule.rule) : "";
    }
    case NodeType.HTTP_REQUEST:
      return `${text(values.method) || "GET"} ${text(values.endpoint).replace(/^https?:\/\//, "")}`;
    case NodeType.CONDITION:
      return summarizeCondition(values.rules);
    case NodeType.EMAIL:
      return text(values.subject) || text(values.to);
    default:
      return text(values.userPrompt) || text(values.content);
  }
};

export const getLiveState = (
  type: string | undefined | null,
  data: Record<string, unknown> | undefined,
): { isOn: boolean; label?: string } | null => {
  if (type === NodeType.SCHEDULE_TRIGGER) {
    const schedule = readSchedule(data?.schedule);
    if (!schedule) return null;
    return schedule.active
      ? { isOn: true, label: "On" }
      : { isOn: false, label: "Off" };
  }
  if (type === NodeType.GITHUB_TRIGGER && hasStoredSecret(data)) {
    return { isOn: typeof data?.connectedAt === "string" };
  }
  if (type === NodeType.WEBHOOK_TRIGGER && hasStoredSecret(data)) {
    return { isOn: true };
  }
  return null;
};

export const suggestVariableName = (
  base: string,
  takenNames: Iterable<string>,
) => {
  const taken = new Set(takenNames);
  if (!taken.has(base)) return base;

  const stem = base.replace(/\d+$/, "") || base;
  let suffix = 2;
  while (taken.has(`${stem}${suffix}`)) suffix++;
  return `${stem}${suffix}`;
};
