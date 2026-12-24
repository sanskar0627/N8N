import { findModel } from "@/features/ai/lib/model-ids";
import { AI_PROVIDERS } from "@/features/ai/providers";
import {
  isAiNodeType,
  resolveAiProvider,
} from "@/features/executions/components/ai-node/config";
import {
  getConditionOperator,
  readConditionRules,
} from "@/features/executions/components/condition/config";
import { readSetData } from "@/features/executions/components/set-data/config";
import { describeSeconds } from "@/features/executions/components/wait/config";
import { readStepFields } from "@/features/executions/lib/step-fields";
import {
  GITHUB_EVENT_CHOICES,
  readGithubEvents,
} from "@/features/triggers/components/github-trigger/events";
import {
  GITLAB_EVENT_CHOICES,
  readGitlabEvents,
} from "@/features/triggers/components/gitlab-trigger/events";
import {
  DEFAULT_FEED_INTERVAL,
  FEED_INTERVAL_LABELS,
} from "@/features/triggers/components/rss-trigger/config";
import { describeRule } from "@/features/triggers/components/schedule-trigger/describe";
import type { ScheduleRule } from "@/features/triggers/components/schedule-trigger/schema";
import {
  readShopifyTopics,
  SHOPIFY_TOPICS,
} from "@/features/triggers/components/shopify-trigger/topics";
import type { TemplateStep } from "@/features/workflows/templates";
import { NodeType } from "@/generated/prisma/enums";

export type StepSetting = { label: string; value: string; isText?: true };

const text = (value: unknown) => (typeof value === "string" ? value : "");

const block = (label: string, value: unknown): StepSetting[] =>
  text(value).trim() ? [{ label, value: text(value), isText: true }] : [];

const line = (label: string, value: string): StepSetting[] =>
  value ? [{ label, value }] : [];

const nameEvents = (
  choices: ReadonlyArray<{ id: string; label: string }>,
  chosen: readonly string[],
) =>
  choices
    .filter(({ id }) => chosen.includes(id))
    .map(({ label }) => label)
    .join(", ");

const describeAi = ({ type, data }: TemplateStep): StepSetting[] => {
  const provider = isAiNodeType(type) ? resolveAiProvider(type, data) : null;
  const model = text(data.model);
  const known = provider
    ? findModel(AI_PROVIDERS[provider].suggestedModels, model)
    : undefined;
  return [
    ...line("Model", known?.name ?? model),
    ...block("Instructions", data.systemPrompt),
    ...block("Prompt", data.userPrompt),
    ...line("Answer as JSON", data.answerAsJson ? "On" : ""),
  ];
};

const describeRules = (data: TemplateStep["data"]) =>
  readConditionRules(data.rules)
    .map(({ value, operator, compare }) => {
      const known = getConditionOperator(operator);
      return [value, known?.label, known?.needsCompare ? compare : ""]
        .filter(Boolean)
        .join(" ");
    })
    .join("\n");

export const describeStepSettings = (step: TemplateStep): StepSetting[] => {
  const { type, data } = step;
  if (isAiNodeType(type)) return describeAi(step);

  switch (type) {
    case NodeType.SCHEDULE_TRIGGER:
      return line("Runs", describeRule(data.suggestedRule as ScheduleRule));
    case NodeType.RSS_TRIGGER:
      return line(
        "Checks the feed",
        FEED_INTERVAL_LABELS[DEFAULT_FEED_INTERVAL],
      );
    case NodeType.STRIPE_TRIGGER:
      return line(
        "Stripe event",
        (data.allowedEventTypes as string[]).join(", "),
      );
    case NodeType.GITHUB_TRIGGER:
      return line(
        "Events",
        nameEvents(GITHUB_EVENT_CHOICES, readGithubEvents(data.events)),
      );
    case NodeType.GITLAB_TRIGGER:
      return line(
        "Events",
        nameEvents(GITLAB_EVENT_CHOICES, readGitlabEvents(data.events)),
      );
    case NodeType.SHOPIFY_TRIGGER:
      return line(
        "Events",
        nameEvents(SHOPIFY_TOPICS, readShopifyTopics(data.events)),
      );
    case NodeType.HTTP_REQUEST:
      return [
        ...block("Address", `${text(data.method)} ${text(data.endpoint)}`),
        ...line("Keep going if the request fails", data.keepGoing ? "On" : ""),
      ];
    case NodeType.CONDITION:
      return block("Check", describeRules(data));
    case NodeType.WAIT:
      return line("Waits", describeSeconds(data.seconds));
    case NodeType.SET_DATA: {
      const { mode, content, fields } = readSetData(data);
      return mode === "text"
        ? block("Text", content)
        : fields.flatMap(({ name, value }) => block(name, value));
    }
    case NodeType.EMAIL:
      return [
        ...line("Subject", text(data.subject)),
        ...block("Message", data.content),
      ];
    case NodeType.GITHUB_ISSUE:
      return [
        ...line("Title", text(data.title)),
        ...line("Labels", text(data.labels)),
        ...block("Text", data.content),
      ];
    case NodeType.NOTION:
      return [
        ...readStepFields(data.fields).flatMap(({ name, value }) =>
          line(`Column ${name}`, value),
        ),
        ...block("Page text", data.content),
      ];
    case NodeType.AIRTABLE:
      return readStepFields(data.fields).flatMap(({ name, value }) =>
        line(`Column ${name}`, value),
      );
    case NodeType.TELEGRAM:
      return [
        ...line("Chat", text(data.chatId)),
        ...block("Message", data.content),
      ];
    default:
      return block("Message", data.content);
  }
};
