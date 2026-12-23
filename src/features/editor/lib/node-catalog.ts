import { AI_NODE_CONFIG } from "@/features/executions/components/ai-node/config";
import { WEBHOOK_MESSAGE_CONFIG } from "@/features/executions/components/webhook-message/config";
import { NodeType } from "@/generated/prisma/enums";

export type NodeGroup = "trigger" | "data" | "ai" | "message";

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
  data: "Data",
  ai: "AI",
  message: "Messages",
};

const NODE_DEFINITIONS: NodeDefinition[] = [
  {
    type: NodeType.MANUAL_TRIGGER,
    group: "trigger",
    label: "Manual trigger",
    description: "Runs when you click Execute workflow",
    icon: "cursor",
    keywords: ["click", "button", "start", "test", "run"],
    outputs: [],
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
      break;
    case "ai":
      if (!text(values.userPrompt)) return "Add a prompt";
      break;
    case "message":
      if (!text(values.content)) return "Add a message";
      break;
  }

  return text(values.variableName) ? null : "Add a variable name";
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
    case NodeType.HTTP_REQUEST:
      return `${text(values.method) || "GET"} ${text(values.endpoint).replace(/^https?:\/\//, "")}`;
    default:
      return text(values.userPrompt) || text(values.content);
  }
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
