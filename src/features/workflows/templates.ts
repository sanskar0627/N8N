import {
  CREDENTIAL_CONFIG,
  getCredentialTypeForNode,
  isCredentialNodeType,
} from "@/features/credentials/config";
import { SOURCE_HANDLE, TARGET_HANDLE } from "@/features/editor/lib/graph";
import {
  getNodeDefinition,
  isTriggerType,
} from "@/features/editor/lib/node-catalog";
import { COLUMN_GAP, ROW_GAP } from "@/features/editor/lib/placement";
import {
  AI_NODE_CONFIG,
  type AiNodeType,
} from "@/features/executions/components/ai-node/config";
import type { ConditionRule } from "@/features/executions/components/condition/config";
import type { HttpRequestFormValues } from "@/features/executions/components/http-request/schema";
import type { WebhookMessageNodeType } from "@/features/executions/components/webhook-message/config";
import { type Branch, getBranch } from "@/features/executions/lib/branches";
import type { ScheduleRule } from "@/features/triggers/components/schedule-trigger/schema";
import { type CredentialType, NodeType } from "@/generated/prisma/enums";

export type TemplateStep = {
  id: string;
  type: NodeType;
  data: Record<string, unknown>;
  after?: Array<string | { step: string; branch: Branch }>;
};

export type WorkflowTemplate = {
  id: string;
  name: string;
  benefit: string;
  steps: TemplateStep[];
};

const trigger = (
  type: NodeType,
  data: Record<string, unknown> = {},
): TemplateStep => ({ id: "start", type, data });

const httpRequest = (
  variableName: string,
  endpoint: string,
  options: Partial<HttpRequestFormValues> = {},
): TemplateStep => ({
  id: variableName,
  type: NodeType.HTTP_REQUEST,
  data: {
    variableName,
    endpoint,
    method: "GET",
    body: "",
    headers: [],
    ...options,
  } satisfies HttpRequestFormValues,
});

const ai = (
  type: AiNodeType,
  variableName: string,
  prompts: { userPrompt: string; systemPrompt?: string },
): TemplateStep => ({
  id: variableName,
  type,
  data: {
    variableName,
    model: AI_NODE_CONFIG[type].defaultModel,
    systemPrompt: "",
    ...prompts,
  },
});

const message = (
  type: WebhookMessageNodeType,
  variableName: string,
  content: string,
): TemplateStep => ({
  id: variableName,
  type,
  data: { variableName, content },
});

const condition = (
  variableName: string,
  rule: ConditionRule,
): TemplateStep => ({
  id: variableName,
  type: NodeType.CONDITION,
  data: { variableName, match: "all", matchCase: false, rules: [rule] },
});

const schedule = (suggestedRule: ScheduleRule) =>
  trigger(NodeType.SCHEDULE_TRIGGER, { suggestedRule });

const telegram = (variableName: string, content: string): TemplateStep => ({
  id: variableName,
  type: NodeType.TELEGRAM,
  data: { variableName, chatId: "", content, hidePreview: false },
});

const email = (
  variableName: string,
  text: { subject: string; content: string },
): TemplateStep => ({
  id: variableName,
  type: NodeType.EMAIL,
  data: { variableName, to: "", from: "", replyTo: "", ...text },
});

const EXCHANGE_RATES_URL =
  "https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,INR,JPY";
const TOP_STORIES_URL =
  "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=15&attributesToRetrieve=title,url,points&attributesToHighlight=";
const NEWS_PROMPT =
  "Here are today's top tech stories:\n\n{{json topStories.httpResponse.data.hits}}\n\nSum up the five most interesting ones, one short line each. Use plain words and include the link.";

const onBranch = (
  branch: Branch,
  step: string,
  next: TemplateStep,
): TemplateStep => ({ ...next, after: [{ step, branch }] });

export const WORKFLOW_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    id: "exchange-rates",
    name: "Today's exchange rates",
    benefit: "See what a dollar is worth in other currencies.",
    steps: [
      trigger(NodeType.MANUAL_TRIGGER),
      httpRequest("exchangeRates", EXCHANGE_RATES_URL),
    ],
  },
  {
    id: "website-check",
    name: "Check a website is up",
    benefit: "Open any page and see whether it answers.",
    steps: [
      trigger(NodeType.MANUAL_TRIGGER),
      httpRequest("websiteCheck", "https://example.com"),
    ],
  },
  {
    id: "news-summary",
    name: "Tech news in five lines",
    benefit: "Fetch today's top stories and let AI sum them up.",
    steps: [
      trigger(NodeType.MANUAL_TRIGGER),
      httpRequest("topStories", TOP_STORIES_URL),
      ai(NodeType.GEMINI, "newsSummary", {
        userPrompt: NEWS_PROMPT,
      }),
    ],
  },
  {
    id: "ai-announcement",
    name: "Write a post with AI",
    benefit: "Turn a few notes into a message and share it on Discord.",
    steps: [
      trigger(NodeType.MANUAL_TRIGGER),
      ai(NodeType.GEMINI, "post", {
        userPrompt:
          "Write a short, friendly announcement from these notes:\n\n- We launched a new version today\n- It is faster and easier to use\n- Everyone can try it for free\n\nReply with the announcement only.",
      }),
      message(NodeType.DISCORD, "announcement", "{{post.geminiResponse}}"),
    ],
  },
  {
    id: "form-reply",
    name: "Draft replies to form answers",
    benefit: "AI writes a reply to each answer and sends it to Slack.",
    steps: [
      trigger(NodeType.GOOGLE_FORM_TRIGGER),
      ai(NodeType.GEMINI, "replyDraft", {
        userPrompt:
          "Someone filled in our form \"{{googleForm.formTitle}}\". Their answers:\n\n{{json googleForm.responses}}\n\nWrite a warm, helpful reply of at most five sentences. Don't promise anything the answers don't mention.",
      }),
      message(
        NodeType.SLACK,
        "slackMessage",
        "New answer to {{googleForm.formTitle}}\n\nSuggested reply:\n{{replyDraft.geminiResponse}}",
      ),
    ],
  },
  {
    id: "form-to-discord",
    name: "Post form answers to Discord",
    benefit: "Your team sees every new answer right away.",
    steps: [
      trigger(NodeType.GOOGLE_FORM_TRIGGER),
      message(
        NodeType.DISCORD,
        "discordMessage",
        "New answer to {{googleForm.formTitle}}\n{{#each googleForm.responses}}\n**{{@key}}**\n{{this}}\n{{/each}}",
      ),
    ],
  },
  {
    id: "payment-to-slack",
    name: "Tell Slack about new payments",
    benefit: "Celebrate each sale the moment it happens.",
    steps: [
      trigger(NodeType.STRIPE_TRIGGER, {
        allowedEventTypes: ["checkout.session.completed"],
      }),
      message(
        NodeType.SLACK,
        "slackMessage",
        "You have a new payment!\nAmount: {{stripe.price}}",
      ),
    ],
  },
  {
    id: "failed-payment-alert",
    name: "Get told when a payment fails",
    benefit: "See the reason on Discord so you can follow up.",
    steps: [
      trigger(NodeType.STRIPE_TRIGGER, {
        allowedEventTypes: ["payment_intent.payment_failed"],
      }),
      message(
        NodeType.DISCORD,
        "discordMessage",
        "A payment failed.\nReason: {{stripe.raw.last_payment_error.message}}\nAmount: {{stripe.price}}",
      ),
    ],
  },
  {
    id: "big-payment-to-slack",
    name: "Cheer for big payments",
    benefit: "Only payments over an amount you choose reach Slack.",
    steps: [
      trigger(NodeType.STRIPE_TRIGGER, {
        allowedEventTypes: ["checkout.session.completed"],
      }),
      condition("isBig", {
        value: "{{stripe.total}}",
        operator: "greater_than",
        compare: "100",
      }),
      onBranch(
        "yes",
        "isBig",
        message(
          NodeType.SLACK,
          "slackMessage",
          "A big payment came in!\nAmount: {{stripe.price}}",
        ),
      ),
    ],
  },
  {
    id: "github-issue-to-slack",
    name: "Share new GitHub issues on Slack",
    benefit: "Your team hears about each one right away.",
    steps: [
      trigger(NodeType.GITHUB_TRIGGER, { events: ["issues"] }),
      message(
        NodeType.SLACK,
        "slackMessage",
        "New issue in {{github.repo}} by {{github.sender}}\n{{github.title}}\n{{github.url}}",
      ),
    ],
  },
  {
    id: "github-pull-request-explained",
    name: "Explain new pull requests in plain words",
    benefit: "AI tells everyone on Discord what a change is about.",
    steps: [
      trigger(NodeType.GITHUB_TRIGGER, { events: ["pull_request"] }),
      ai(NodeType.GEMINI, "explanation", {
        userPrompt:
          "A pull request was opened in {{github.repo}}.\n\nTitle: {{github.title}}\nDescription:\n{{github.message}}\n\nExplain in at most three short sentences what it changes and why it matters. Write for someone who doesn't code, and only use what is written above.",
      }),
      message(
        NodeType.DISCORD,
        "discordMessage",
        "**{{github.title}}** (by {{github.sender}})\n{{explanation.geminiResponse}}\n{{github.url}}",
      ),
    ],
  },
  {
    id: "form-sorting",
    name: "Sort good and bad feedback",
    benefit: "AI reads each answer. Praise is emailed, problems go to Slack.",
    steps: [
      trigger(NodeType.GOOGLE_FORM_TRIGGER),
      ai(NodeType.GEMINI, "mood", {
        userPrompt:
          "Someone filled in our form. Their answers:\n\n{{json googleForm.responses}}\n\nIs this good or bad feedback? Reply with one word only: GOOD or BAD.",
      }),
      condition("isGood", {
        value: "{{mood.geminiResponse}}",
        operator: "starts_with",
        compare: "GOOD",
      }),
      onBranch(
        "yes",
        "isGood",
        email("praise", {
          subject: "Good feedback on {{googleForm.formTitle}}",
          content:
            "Someone left good feedback:\n{{#each googleForm.responses}}\n{{@key}}\n{{this}}\n{{/each}}",
        }),
      ),
      onBranch(
        "no",
        "isGood",
        message(
          NodeType.SLACK,
          "problem",
          "Someone is not happy. Their answers to {{googleForm.formTitle}}:\n{{#each googleForm.responses}}\n*{{@key}}*\n{{this}}\n{{/each}}",
        ),
      ),
    ],
  },
  {
    id: "website-down",
    name: "Get told when a website is down",
    benefit: "Checks a page every hour and alerts you on Telegram.",
    steps: [
      schedule({ mode: "hourly", minute: 0 }),
      httpRequest("website", "https://example.com", { keepGoing: true }),
      condition("isUp", {
        value: "{{website.ok}}",
        operator: "is_true",
        compare: "",
      }),
      onBranch(
        "no",
        "isUp",
        telegram("alert", "Your website is not answering.\n{{website.error}}"),
      ),
    ],
  },
  {
    id: "daily-exchange-rates",
    name: "Exchange rates by email",
    benefit: "Start each day knowing what a dollar is worth.",
    steps: [
      schedule({ mode: "daily", time: "09:00" }),
      httpRequest("exchangeRates", EXCHANGE_RATES_URL),
      email("ratesEmail", {
        subject: "Exchange rates for {{exchangeRates.httpResponse.data.date}}",
        content:
          "One US dollar is worth:\n\n{{#each exchangeRates.httpResponse.data.rates}}\n{{@key}}: {{this}}\n{{/each}}",
      }),
    ],
  },
  {
    id: "daily-news",
    name: "Morning tech news on your phone",
    benefit: "AI picks five stories a day and sends them on Telegram.",
    steps: [
      schedule({ mode: "daily", time: "08:00" }),
      httpRequest("topStories", TOP_STORIES_URL),
      ai(NodeType.GEMINI, "newsSummary", { userPrompt: NEWS_PROMPT }),
      telegram("newsMessage", "{{newsSummary.geminiResponse}}"),
    ],
  },
  {
    id: "webhook-to-telegram",
    name: "Send anything to Telegram",
    benefit: "Other apps call your link and you get a message.",
    steps: [
      trigger(NodeType.WEBHOOK_TRIGGER),
      telegram("telegramMessage", "New message:\n{{json webhook.body}}"),
    ],
  },
];

const TEMPLATE_GROUPS: { title: string; triggers: NodeType[] }[] = [
  { title: "Run it yourself", triggers: [NodeType.MANUAL_TRIGGER] },
  { title: "On a schedule", triggers: [NodeType.SCHEDULE_TRIGGER] },
  {
    title: "When someone fills in a form",
    triggers: [NodeType.GOOGLE_FORM_TRIGGER],
  },
  { title: "When a payment happens", triggers: [NodeType.STRIPE_TRIGGER] },
  {
    title: "When another app has news",
    triggers: [NodeType.GITHUB_TRIGGER, NodeType.WEBHOOK_TRIGGER],
  },
];

export const getTemplateGroups = () =>
  TEMPLATE_GROUPS.map(({ title, triggers }) => ({
    title,
    templates: WORKFLOW_TEMPLATES.filter(({ steps }) =>
      triggers.includes(steps[0].type),
    ),
  }));

export const findWorkflowTemplate = (id: string) =>
  WORKFLOW_TEMPLATES.find((template) => template.id === id);

const getSources = (steps: readonly TemplateStep[], index: number) =>
  (steps[index].after ?? (index === 0 ? [] : [steps[index - 1].id])).map(
    (source) =>
      typeof source === "string" ? { step: source, branch: null } : source,
  );

export const buildTemplateGraph = (
  { steps }: WorkflowTemplate,
  createNodeId: () => string,
) => {
  const placed = new Map<
    string,
    { id: string; column: number; type: NodeType }
  >();
  const rows = new Map<number, number>();
  const edges: Array<{
    source: string;
    target: string;
    sourceHandle: string;
    targetHandle: string;
  }> = [];

  const nodes = steps.map((step, index) => {
    const id = createNodeId();
    const sources = getSources(steps, index).map(
      ({ step: sourceId, branch }) => {
        const source = placed.get(sourceId);
        if (!source) {
          throw new Error(`Step "${step.id}" comes before "${sourceId}"`);
        }
        if (getBranch(source.type, branch) !== branch) {
          throw new Error(
            `Step "${step.id}" needs a Yes or No after a condition, and only there`,
          );
        }
        return { ...source, branch };
      },
    );
    const column = Math.max(-1, ...sources.map((source) => source.column)) + 1;
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    placed.set(step.id, { id, column, type: step.type });

    for (const source of sources) {
      edges.push({
        source: source.id,
        target: id,
        sourceHandle: source.branch ?? SOURCE_HANDLE,
        targetHandle: TARGET_HANDLE,
      });
    }

    return {
      id,
      type: step.type,
      position: { x: column * COLUMN_GAP, y: row * ROW_GAP },
      data: structuredClone(step.data),
    };
  });

  return { nodes, edges };
};

const CREDENTIAL_NEEDS: Partial<Record<CredentialType, string>> = {
  OPENROUTER: "an OpenRouter key",
  ANTHROPIC: "an Anthropic key",
  GEMINI: "a Gemini key",
  DISCORD: "a Discord channel",
  SLACK: "a Slack channel",
  TELEGRAM: "a Telegram bot",
  RESEND: "a Resend key",
};

const TRIGGER_NEEDS: Partial<Record<NodeType, string>> = {
  GOOGLE_FORM_TRIGGER: "a Google Form",
  STRIPE_TRIGGER: "a Stripe account",
  GITHUB_TRIGGER: "a GitHub repo",
  WEBHOOK_TRIGGER: "an app that can call a link",
};

export const getTemplateNeeds = ({ steps }: WorkflowTemplate): string[] => {
  const needs = steps.flatMap(({ type }) => {
    if (isTriggerType(type)) return TRIGGER_NEEDS[type] ?? [];
    if (!isCredentialNodeType(type)) return [];
    const credentialType = getCredentialTypeForNode(type);
    return (
      CREDENTIAL_NEEDS[credentialType] ??
      `${CREDENTIAL_CONFIG[credentialType].label} access`
    );
  });
  return [...new Set(needs)];
};

export const getTemplateIcons = ({ steps }: WorkflowTemplate) =>
  steps.flatMap(({ id, type }) => {
    const definition = getNodeDefinition(type);
    return definition
      ? [{ id, icon: definition.icon, label: definition.label }]
      : [];
  });
