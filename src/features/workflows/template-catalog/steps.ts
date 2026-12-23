import {
  AI_NODE_CONFIG,
  type AiNodeType,
} from "@/features/executions/components/ai-node/config";
import type { ConditionRule } from "@/features/executions/components/condition/config";
import type { WebhookMessageNodeType } from "@/features/executions/components/webhook-message/config";
import type { Branch } from "@/features/executions/lib/branches";
import type { ScheduleRule } from "@/features/triggers/components/schedule-trigger/schema";
import { NodeType } from "@/generated/prisma/enums";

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

type Source = NonNullable<TemplateStep["after"]>[number];

export const after = (sources: Source[], step: TemplateStep): TemplateStep => ({
  ...step,
  after: sources,
});

export const ifYes = (step: string, next: TemplateStep) =>
  after([{ step, branch: "yes" }], next);

export const ifNo = (step: string, next: TemplateStep) =>
  after([{ step, branch: "no" }], next);

export const trigger = (
  stepName: string,
  type: NodeType,
  data: Record<string, unknown> = {},
): TemplateStep => ({ id: "start", type, data: { stepName, ...data } });

export const manual = () => trigger("Start", NodeType.MANUAL_TRIGGER);

export const schedule = (stepName: string, suggestedRule: ScheduleRule) =>
  trigger(stepName, NodeType.SCHEDULE_TRIGGER, { suggestedRule });

const createStep = (
  stepName: string,
  type: NodeType,
  variableName: string,
  data: Record<string, unknown>,
): TemplateStep => ({
  id: variableName,
  type,
  data: { stepName, variableName, ...data },
});

export const httpRequest = (
  stepName: string,
  variableName: string,
  endpoint: string,
  options: { keepGoing?: true } = {},
) =>
  createStep(stepName, NodeType.HTTP_REQUEST, variableName, {
    endpoint,
    method: "GET",
    body: "",
    headers: [],
    ...options,
  });

export const ai = (
  stepName: string,
  type: AiNodeType,
  variableName: string,
  prompts: {
    userPrompt: string;
    systemPrompt?: string;
    answerAsJson?: true;
    model?: string;
  },
) =>
  createStep(stepName, type, variableName, {
    model: AI_NODE_CONFIG[type].defaultModel,
    systemPrompt: "",
    ...prompts,
  });

export const writeText = (
  stepName: string,
  variableName: string,
  content: string,
) =>
  createStep(stepName, NodeType.SET_DATA, variableName, {
    mode: "text",
    content,
    fields: [],
  });

export const writeValues = (
  stepName: string,
  variableName: string,
  values: Record<string, string>,
) =>
  createStep(stepName, NodeType.SET_DATA, variableName, {
    mode: "fields",
    content: "",
    fields: Object.entries(values).map(([name, value]) => ({ name, value })),
  });

export const wait = (stepName: string, variableName: string, seconds: number) =>
  createStep(stepName, NodeType.WAIT, variableName, { seconds });

export const condition = (
  stepName: string,
  variableName: string,
  ...rules: ConditionRule[]
) =>
  createStep(stepName, NodeType.CONDITION, variableName, {
    match: "all",
    matchCase: false,
    rules,
  });

export const message = (
  stepName: string,
  type: WebhookMessageNodeType,
  variableName: string,
  content: string,
) => createStep(stepName, type, variableName, { content });

export const telegram = (
  stepName: string,
  variableName: string,
  content: string,
  chatId = "",
) =>
  createStep(stepName, NodeType.TELEGRAM, variableName, {
    chatId,
    content,
    hidePreview: false,
  });

export const email = (
  stepName: string,
  variableName: string,
  text: { subject: string; content: string },
) =>
  createStep(stepName, NodeType.EMAIL, variableName, {
    to: "",
    from: "",
    replyTo: "",
    ...text,
  });

export const githubIssue = (
  stepName: string,
  variableName: string,
  text: { title: string; content: string; labels: string },
) =>
  createStep(stepName, NodeType.GITHUB_ISSUE, variableName, {
    repo: "",
    ...text,
  });

export const notionPage = (
  stepName: string,
  variableName: string,
  { title, content }: { title: string; content: string },
) =>
  createStep(stepName, NodeType.NOTION, variableName, {
    dataSourceId: "",
    databaseName: "",
    fields: [{ id: "", name: "Name", type: "title", value: title }],
    content,
  });

export const airtableRecord = (
  stepName: string,
  variableName: string,
  values: Record<string, string>,
) =>
  createStep(stepName, NodeType.AIRTABLE, variableName, {
    baseId: "",
    tableId: "",
    tableName: "",
    fields: Object.entries(values).map(([name, value]) => ({
      id: "",
      name,
      type: "",
      value,
    })),
  });

export const TOP_STORIES_URL =
  "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=15&attributesToRetrieve=title,url,points&attributesToHighlight=";

export const NEWS_PROMPT =
  "Here are today's top tech stories:\n\n{{json topStories.httpResponse.data.hits}}\n\nSum up the five most interesting ones, one short line each. Use plain words and include the link.";

export const findPlace = (stepName: string, city: string) =>
  httpRequest(
    stepName,
    "place",
    `https://geocoding-api.open-meteo.com/v1/search?name=${city}&count=1&language=en`,
  );

const PLACE = "place.httpResponse.data.results.0";

export const PLACE_NAME = `{{${PLACE}.name}}`;
export const PLACE_QUERY = `latitude={{${PLACE}.latitude}}&longitude={{${PLACE}.longitude}}`;
