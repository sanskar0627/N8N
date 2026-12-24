import { getStepLabel } from "@/features/editor/lib/step-name";
import {
  buildTemplateGraph,
  getTemplateIcons,
  type TemplateStep,
  WORKFLOW_TEMPLATES,
  type WorkflowTemplate,
} from "@/features/workflows/templates";
import type { NodeType } from "@/generated/prisma/enums";
import { APP_AUTOMATIONS } from "./content/apps";
import { FORM_AUTOMATIONS } from "./content/forms";
import { MANUAL_AUTOMATIONS } from "./content/manual";
import { PAYMENT_AUTOMATIONS } from "./content/payments";
import { SCHEDULE_AUTOMATIONS } from "./content/schedule";
import type { AutomationContent, AutomationLibrary } from "./types";

export const automationContent: AutomationLibrary = {
  ...PAYMENT_AUTOMATIONS,
  ...FORM_AUTOMATIONS,
  ...APP_AUTOMATIONS,
  ...SCHEDULE_AUTOMATIONS,
  ...MANUAL_AUTOMATIONS,
};

export type Automation = AutomationContent & { template: WorkflowTemplate };

export const automations: Automation[] = WORKFLOW_TEMPLATES.flatMap(
  (template) => {
    const content = automationContent[template.id];
    return content ? [{ ...content, template }] : [];
  },
);

const listOf = (library: AutomationLibrary) =>
  automations.filter(({ template }) => template.id in library);

export const AUTOMATION_GROUPS = [
  {
    title: "Payments and orders",
    text: "Tell your team when money comes in or a payment goes wrong.",
    automations: listOf(PAYMENT_AUTOMATIONS),
  },
  {
    title: "Forms and leads",
    text: "Do something useful with each answer to a form.",
    automations: listOf(FORM_AUTOMATIONS),
  },
  {
    title: "Chat, code, feeds and webhooks",
    text: "Start a workflow when something happens in another app.",
    automations: listOf(APP_AUTOMATIONS),
  },
  {
    title: "On a schedule",
    text: "Let checks, reminders and reports run by themselves.",
    automations: listOf(SCHEDULE_AUTOMATIONS),
  },
  {
    title: "AI tools you start yourself",
    text: "Paste a text, press Run workflow and read the result.",
    automations: listOf(MANUAL_AUTOMATIONS),
  },
];

export const otherTemplates = WORKFLOW_TEMPLATES.filter(
  ({ id }) => !(id in automationContent),
);

export const findAutomation = (slug: string) =>
  automations.find((automation) => automation.slug === slug);

export const getAutomationPath = (slug: string) => `/automations/${slug}`;

export const getDownloadPath = (slug: string) =>
  `${getAutomationPath(slug)}/download`;

export const getRelatedAutomations = ({ related }: AutomationContent) =>
  related.flatMap(
    (id) => automations.find(({ template }) => template.id === id) ?? [],
  );

export const getAutomationsUsing = (types: readonly NodeType[]) =>
  automations.filter(({ template }) =>
    template.steps.some(({ type }) => types.includes(type)),
  );

export const nameStep = (step: TemplateStep) => getStepLabel(step);

export const getStepIcon = (template: WorkflowTemplate, stepId: string) =>
  getTemplateIcons(template).find(({ id }) => id === stepId) ?? {
    id: stepId,
    icon: "globe",
    label: "Step",
  };

const BRANCH_WORDS = { yes: "Yes", no: "No" } as const;

export const describeOrder = (
  { steps }: WorkflowTemplate,
  index: number,
): string | null => {
  const sources = steps[index].after;
  if (!sources) return null;
  const nameOf = (id: string) => {
    const source = steps.find((step) => step.id === id);
    return source ? `"${nameStep(source)}"` : "";
  };
  const [first] = sources;
  if (typeof first !== "string") {
    return `Runs when the answer to ${nameOf(first.step)} is ${BRANCH_WORDS[first.branch]}`;
  }
  const names = sources.map((source) =>
    nameOf(typeof source === "string" ? source : source.step),
  );
  return `Runs after ${names.join(" and ")}`;
};

export const buildDrawing = (template: WorkflowTemplate) => {
  const { steps } = template;
  let next = 0;
  const { nodes, edges } = buildTemplateGraph(template, () => steps[next++].id);
  return { nodes, edges };
};
