import { isCredentialNodeType } from "@/features/credentials/config";
import { canUseStoredKey } from "@/features/executions/components/ai-node/config";
import {
  getConditionProblem,
  summarizeCondition,
} from "@/features/executions/components/condition/config";
import { readSavedHeaderName } from "@/features/executions/components/http-request/saved-header";
import {
  getSetDataProblem,
  summarizeSetData,
} from "@/features/executions/components/set-data/config";
import {
  describeSeconds,
  isWaitSeconds,
} from "@/features/executions/components/wait/config";
import { readStepFields } from "@/features/executions/lib/step-fields";
import {
  describeGithubEvents,
  readGithubEvents,
} from "@/features/triggers/components/github-trigger/events";
import {
  describeGitlabEvents,
  readGitlabEvents,
} from "@/features/triggers/components/gitlab-trigger/events";
import {
  readFeedCheck,
  readFeedSchedule,
} from "@/features/triggers/components/rss-trigger/config";
import { describeRule } from "@/features/triggers/components/schedule-trigger/describe";
import { readSchedule } from "@/features/triggers/components/schedule-trigger/schema";
import {
  describeShopifyTopics,
  readShopifyTopics,
} from "@/features/triggers/components/shopify-trigger/topics";
import { readWatchedWorkflows } from "@/features/triggers/components/workflow-failed-trigger/config";
import { isConnectedByEvents } from "@/features/triggers/lib/connected-triggers";
import { isTimedTrigger } from "@/features/triggers/lib/timed-triggers";
import { hasStoredSecret } from "@/features/workflows/lib/stored-secret";
import { NodeType } from "@/generated/prisma/enums";
import { getNodeDefinition } from "./node-definitions";

export * from "./node-definitions";

const isMissingCredential = (type: string, data: Record<string, unknown>) =>
  isCredentialNodeType(type) &&
  !text(data.credentialId) &&
  !(hasStoredSecret(data) && canUseStoredKey(type, data));

const getEmptyHeader = (headers: unknown): string | undefined =>
  Array.isArray(headers)
    ? headers.find((header) => text(header?.key) && !text(header?.value))?.key
    : undefined;

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

const getAppProblem = (
  type: string,
  data: Record<string, unknown>,
): string | null => {
  const filled = readStepFields(data.fields).filter(({ value }) => text(value));
  switch (type) {
    case NodeType.GITHUB_ISSUE:
      if (!text(data.repo)) return "Choose a repository";
      return text(data.title) ? null : "Add a title";
    case NodeType.NOTION:
      if (!text(data.dataSourceId)) return "Choose a database";
      return filled.some((field) => field.type === "title")
        ? null
        : "Add a name for the page";
    case NodeType.AIRTABLE:
      if (!text(data.baseId) || !text(data.tableId)) return "Choose a table";
      return filled.length > 0 ? null : "Fill in at least one field";
    default:
      return null;
  }
};

export const getSetupProblem = (
  type: string | undefined | null,
  data: Record<string, unknown> | undefined,
): string | null => {
  const definition = getNodeDefinition(type);
  if (!definition || definition.group === "trigger") return null;

  const values = data ?? {};
  switch (definition.group) {
    case "data":
      if (definition.type === NodeType.SET_DATA) {
        const problem = getSetDataProblem(values);
        if (problem) return problem;
        break;
      }
      if (!text(values.endpoint)) return "Add a URL";
      if (!text(values.method)) return "Choose a method";
      if (getEmptyHeader(values.headers)) {
        return `Add a value for the ${getEmptyHeader(values.headers)} header`;
      }
      if (readSavedHeaderName(values) && !hasStoredSecret(values)) {
        return `Add the saved ${readSavedHeaderName(values)} key again`;
      }
      break;
    case "ai":
      if (!text(values.userPrompt)) return "Add a prompt";
      break;
    case "logic": {
      if (definition.type === NodeType.WAIT) {
        if (!isWaitSeconds(values.seconds)) return "Choose how long to wait";
        break;
      }
      const problem = getConditionProblem(values.rules);
      if (problem) return problem;
      break;
    }
    case "app": {
      const problem =
        (isMissingCredential(definition.type, values)
          ? "Add a credential"
          : null) ?? getAppProblem(definition.type, values);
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
    case NodeType.GITLAB_TRIGGER:
      return typeof values.connectedAt === "string"
        ? describeGitlabEvents(readGitlabEvents(values.events))
        : "Waiting for GitLab";
    case NodeType.SHOPIFY_TRIGGER:
      return typeof values.connectedAt === "string"
        ? describeShopifyTopics(readShopifyTopics(values.events))
        : "Waiting for Shopify";
    case NodeType.TYPEFORM_TRIGGER:
      return typeof values.connectedAt === "string"
        ? "When your form is answered"
        : "Waiting for Typeform";
    case NodeType.TELEGRAM_TRIGGER:
      return text(values.botUsername)
        ? `Messages to @${text(values.botUsername)}`
        : "When your bot gets a message";
    case NodeType.RSS_TRIGGER: {
      const schedule = readFeedSchedule(values.schedule);
      if (!schedule) return "";
      const isFailing = readFeedCheck(values.feedCheck)?.problem;
      if (schedule.active && isFailing) return "The last check didn't work";
      return text(values.feedTitle) || describeRule(schedule.rule);
    }
    case NodeType.WORKFLOW_FAILED_TRIGGER: {
      const count = readWatchedWorkflows(values.workflowIds).length;
      if (count === 0) return "Watches all your workflows";
      return `Watches ${count} ${count === 1 ? "workflow" : "workflows"}`;
    }
    case NodeType.SCHEDULE_TRIGGER: {
      const schedule = readSchedule(values.schedule);
      return schedule ? describeRule(schedule.rule) : "";
    }
    case NodeType.HTTP_REQUEST:
      return `${text(values.method) || "GET"} ${text(values.endpoint).replace(/^https?:\/\//, "")}`;
    case NodeType.CONDITION:
      return summarizeCondition(values.rules);
    case NodeType.SET_DATA:
      return summarizeSetData(values);
    case NodeType.WAIT:
      return isWaitSeconds(values.seconds)
        ? describeSeconds(values.seconds)
        : "";
    case NodeType.GITHUB_ISSUE:
      return text(values.repo);
    case NodeType.NOTION:
      return text(values.databaseName);
    case NodeType.AIRTABLE:
      return text(values.tableName) || text(values.tableId);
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
  if (isTimedTrigger(type)) {
    const schedule = readSchedule(data?.schedule);
    if (!schedule) return null;
    return schedule.active
      ? { isOn: true, label: "On" }
      : { isOn: false, label: "Off" };
  }
  if (type === NodeType.TELEGRAM_TRIGGER) {
    return typeof data?.connectedAt === "string" ? { isOn: true } : null;
  }
  if (type === NodeType.WORKFLOW_FAILED_TRIGGER) return { isOn: true };
  if (isConnectedByEvents(type) && hasStoredSecret(data)) {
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
