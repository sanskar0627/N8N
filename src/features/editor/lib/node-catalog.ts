import { isCredentialNodeType } from "@/features/credentials/config";
import {
  getConditionProblem,
  summarizeCondition,
} from "@/features/executions/components/condition/config";
import {
  describeGithubEvents,
  readGithubEvents,
} from "@/features/triggers/components/github-trigger/events";
import { describeRule } from "@/features/triggers/components/schedule-trigger/describe";
import { readSchedule } from "@/features/triggers/components/schedule-trigger/schema";
import { hasStoredSecret } from "@/features/workflows/lib/stored-secret";
import { NodeType } from "@/generated/prisma/enums";
import { getNodeDefinition } from "./node-definitions";

export * from "./node-definitions";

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
