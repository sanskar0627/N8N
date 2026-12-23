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
import { COLUMN_GAP, GRID, ROW_GAP } from "@/features/editor/lib/placement";
import { type Branch, getBranch } from "@/features/executions/lib/branches";
import { type CredentialType, NodeType } from "@/generated/prisma/enums";
import { APP_TEMPLATES } from "./template-catalog/apps";
import { FORM_TEMPLATES } from "./template-catalog/forms";
import { MANUAL_TEMPLATES } from "./template-catalog/manual";
import { PAYMENT_TEMPLATES } from "./template-catalog/payments";
import { SCHEDULE_TEMPLATES } from "./template-catalog/schedule";
import type { TemplateStep, WorkflowTemplate } from "./template-catalog/steps";
import {
  TEMPLATE_GROUPS,
  type TemplateGroupId,
  type TemplateSummary,
} from "./template-groups";

export type { TemplateStep, WorkflowTemplate };

export const WORKFLOW_TEMPLATES: readonly WorkflowTemplate[] = [
  ...MANUAL_TEMPLATES,
  ...SCHEDULE_TEMPLATES,
  ...FORM_TEMPLATES,
  ...PAYMENT_TEMPLATES,
  ...APP_TEMPLATES,
];

export const GROUP_BY_TRIGGER: Partial<Record<NodeType, TemplateGroupId>> = {
  [NodeType.MANUAL_TRIGGER]: "manual",
  [NodeType.SCHEDULE_TRIGGER]: "schedule",
  [NodeType.GOOGLE_FORM_TRIGGER]: "forms",
  [NodeType.TYPEFORM_TRIGGER]: "forms",
  [NodeType.STRIPE_TRIGGER]: "payments",
  [NodeType.SHOPIFY_TRIGGER]: "payments",
  [NodeType.WEBHOOK_TRIGGER]: "apps",
  [NodeType.GITHUB_TRIGGER]: "apps",
  [NodeType.GITLAB_TRIGGER]: "apps",
  [NodeType.TELEGRAM_TRIGGER]: "apps",
  [NodeType.RSS_TRIGGER]: "apps",
  [NodeType.WORKFLOW_FAILED_TRIGGER]: "apps",
};

const getTemplateGroup = ({ steps }: WorkflowTemplate): TemplateGroupId =>
  GROUP_BY_TRIGGER[steps[0].type] ?? "apps";

export const getTemplateGroups = () =>
  TEMPLATE_GROUPS.map(({ id, title }) => ({
    title,
    templates: WORKFLOW_TEMPLATES.filter(
      (template) => getTemplateGroup(template) === id,
    ),
  }));

export const findWorkflowTemplate = (id: string) =>
  WORKFLOW_TEMPLATES.find((template) => template.id === id);

const getSources = (steps: readonly TemplateStep[], index: number) =>
  (steps[index].after ?? (index === 0 ? [] : [steps[index - 1].id])).map(
    (source) =>
      typeof source === "string" ? { step: source, branch: null } : source,
  );

type PlacedStep = {
  id: string;
  type: NodeType;
  column: number;
  y: number;
  sources: Array<{ step: PlacedStep; branch: Branch | null }>;
};

const BRANCH_Y: Record<Branch, number> = { yes: -ROW_GAP / 2, no: ROW_GAP / 2 };

const average = (values: number[]) =>
  values.length === 0
    ? 0
    : values.reduce((sum, value) => sum + value, 0) / values.length;

const spreadColumn = (steps: PlacedStep[]) => {
  const wanted = new Map(
    steps.map((step) => [
      step,
      average(
        step.sources.map(
          (source) =>
            source.step.y + (source.branch ? BRANCH_Y[source.branch] : 0),
        ),
      ),
    ]),
  );
  const readY = (step: PlacedStep) => wanted.get(step) ?? 0;
  const ordered = [...steps].sort((a, b) => readY(a) - readY(b));
  for (const [index, step] of ordered.entries()) {
    step.y = Math.max(
      readY(step),
      index === 0 ? Number.NEGATIVE_INFINITY : ordered[index - 1].y + ROW_GAP,
    );
  }
  const shift = average(ordered.map((step) => readY(step) - step.y));
  for (const step of ordered) {
    step.y = Math.round((step.y + shift) / GRID) * GRID;
  }
};

export const buildTemplateGraph = (
  { steps }: WorkflowTemplate,
  createNodeId: () => string,
) => {
  const placed = new Map<string, PlacedStep>();

  for (const [index, step] of steps.entries()) {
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
        return { step: source, branch };
      },
    );
    placed.set(step.id, {
      id: createNodeId(),
      type: step.type,
      column: Math.max(-1, ...sources.map((source) => source.step.column)) + 1,
      y: 0,
      sources,
    });
  }

  const all = [...placed.values()];
  const lastColumn = Math.max(...all.map(({ column }) => column));
  for (let column = 1; column <= lastColumn; column++) {
    spreadColumn(all.filter((step) => step.column === column));
  }

  return {
    nodes: steps.map((step) => {
      const { id, column, y } = placed.get(step.id) as PlacedStep;
      return {
        id,
        type: step.type,
        position: { x: column * COLUMN_GAP, y },
        data: structuredClone(step.data),
      };
    }),
    edges: all.flatMap((target) =>
      target.sources.map((source) => ({
        source: source.step.id,
        target: target.id,
        sourceHandle: source.branch ?? SOURCE_HANDLE,
        targetHandle: TARGET_HANDLE,
      })),
    ),
  };
};

const CREDENTIAL_NEEDS: Partial<Record<CredentialType, string>> = {
  OPENROUTER: "an OpenRouter key",
  ANTHROPIC: "an Anthropic key",
  GEMINI: "a Gemini key",
  DISCORD: "a Discord channel",
  SLACK: "a Slack channel",
  TELEGRAM: "a Telegram bot",
  RESEND: "a Resend key",
  GITHUB: "a GitHub token",
  NOTION: "a Notion connection",
  AIRTABLE: "an Airtable token",
  OPENAI: "an OpenAI key",
  GROQ: "a Groq key",
  MISTRAL: "a Mistral key",
  DEEPSEEK: "a DeepSeek key",
  XAI: "an xAI key",
};

const TRIGGER_NEEDS: Partial<Record<NodeType, string>> = {
  GOOGLE_FORM_TRIGGER: "a Google Form",
  STRIPE_TRIGGER: "a Stripe account",
  GITHUB_TRIGGER: "a GitHub repo",
  WEBHOOK_TRIGGER: "an app that can call a link",
  TELEGRAM_TRIGGER: "a Telegram bot",
  RSS_TRIGGER: "a feed or website",
  GITLAB_TRIGGER: "a GitLab project",
  SHOPIFY_TRIGGER: "a Shopify store",
  TYPEFORM_TRIGGER: "a Typeform",
};

export const getTemplateNeeds = ({ steps }: WorkflowTemplate): string[] => {
  const needs = steps.flatMap(({ type, data }) => {
    if (isTriggerType(type)) return TRIGGER_NEEDS[type] ?? [];
    if (!isCredentialNodeType(type)) return [];
    const credentialType = getCredentialTypeForNode(type, data);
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

export const getTemplateSummaries = (): TemplateSummary[] => {
  const summaries = WORKFLOW_TEMPLATES.map((template) => ({
    id: template.id,
    name: template.name,
    benefit: template.benefit,
    group: getTemplateGroup(template),
    icons: getTemplateIcons(template),
    needs: getTemplateNeeds(template),
  }));
  return TEMPLATE_GROUPS.flatMap(({ id }) =>
    summaries.filter(({ group }) => group === id),
  );
};
