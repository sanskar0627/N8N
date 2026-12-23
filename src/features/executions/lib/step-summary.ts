import {
  getNodeDefinition,
  isTriggerType,
} from "@/features/editor/lib/node-definitions";
import {
  isAiNodeType,
  JSON_OUTPUT_FIELD,
} from "@/features/executions/components/ai-node/config";
import { SET_DATA_CONFIG } from "@/features/executions/components/set-data/config";
import {
  describeSeconds,
  WAIT_CONFIG,
} from "@/features/executions/components/wait/config";
import { hasBranches } from "@/features/executions/lib/branches";
import { asRecord } from "@/features/executions/lib/record";
import { NodeType } from "@/generated/prisma/enums";

export type StepResultStatus =
  | "done"
  | "failed"
  | "other_path"
  | "skipped"
  | "unknown";

export type StepResult = {
  key: string;
  type: string | null;
  label: string;
  name: string | null;
  status: StepResultStatus;
  hasValue: boolean;
  error?: string;
};

export const getMainValue = (type: string | null, value: unknown): unknown => {
  const record = asRecord(value);
  if ("httpResponse" in record) return asRecord(record.httpResponse).data;
  if (isTriggerType(type) && "raw" in record) {
    const { raw, ...fields } = record;
    return { ...fields, raw };
  }

  if (type === NodeType.SET_DATA) {
    const { [SET_DATA_CONFIG.textField]: text, ...others } = record;
    return typeof text === "string" && Object.keys(others).length === 0
      ? text
      : value;
  }
  if (getNodeDefinition(type)?.group === "app") return value;
  if (type && isAiNodeType(type) && JSON_OUTPUT_FIELD in record) {
    return record[JSON_OUTPUT_FIELD];
  }

  const field = getNodeDefinition(type)?.outputs[0]?.path;
  if (field && !isTriggerType(type) && typeof record[field] === "string") {
    return record[field];
  }
  return value;
};

const shorten = (text: string, limit = 140) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > limit
    ? `${line.slice(0, limit).toWellFormed().trimEnd()}…`
    : line;
};

const countItems = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

const listScalars = (value: unknown, limit: number): string[] => {
  const found: string[] = [];
  for (const [key, child] of Object.entries(asRecord(value))) {
    if (found.length >= limit) break;
    if (Array.isArray(child)) {
      found.push(`${key} ${countItems(child.length, "item")}`);
    } else if (child && typeof child === "object") {
      found.push(...listScalars(child, limit - found.length));
    } else if (child !== null && child !== "") {
      found.push(`${key} ${shorten(String(child), 40)}`);
    }
  }
  return found;
};

const previewValue = (value: unknown): string => {
  if (typeof value === "string") {
    const title = value.slice(0, 20_000).match(/<title[^<>]*>([^<]+)/i)?.[1];
    return shorten(title ? `Page "${title.trim()}"` : value) || "Empty text";
  }
  if (Array.isArray(value)) return countItems(value.length, "item");
  if (value && typeof value === "object") {
    return shorten(listScalars(value, 6).join(", ")) || "Empty";
  }
  return value === null || value === undefined ? "Empty" : String(value);
};

const joinPresent = (values: unknown[], separator: string) =>
  shorten(
    values
      .filter((value) => value !== null && value !== undefined && value !== "")
      .join(separator),
  );

const summarizeTrigger = (
  type: string | null,
  record: Record<string, unknown>,
): string => {
  switch (type) {
    case NodeType.STRIPE_TRIGGER:
      return joinPresent(
        [record.eventType, joinPresent([record.amount, record.currency], " ")],
        ", ",
      );
    case NodeType.GITHUB_TRIGGER:
      return joinPresent([record.title, record.repo], ", ");
    case NodeType.GITLAB_TRIGGER:
      return joinPresent([record.title, record.project], ", ");
    case NodeType.TELEGRAM_TRIGGER:
      return joinPresent([record.from, record.text || record.kind], ": ");
    case NodeType.RSS_TRIGGER:
      return joinPresent([record.title, record.feedTitle], ", ");
    case NodeType.SHOPIFY_TRIGGER:
      return joinPresent([record.title, record.price], ", ");
    case NodeType.TYPEFORM_TRIGGER:
      return listScalars(record.answers, 6).join(", ");
    case NodeType.WORKFLOW_FAILED_TRIGGER:
      return joinPresent([record.workflowName, record.error], ": ");
    case NodeType.GOOGLE_FORM_TRIGGER:
      return listScalars(record.responses, 6).join(", ");
    case NodeType.WEBHOOK_TRIGGER:
      return record.body ? previewValue(record.body) : "";
    case NodeType.SCHEDULE_TRIGGER:
      return joinPresent([record.weekday, record.date, record.time], " ");
    default:
      return "";
  }
};

const summarizeAction = (
  type: string | null,
  record: Record<string, unknown>,
): string => {
  switch (type) {
    case NodeType.WAIT:
      return `Waited ${describeSeconds(record[WAIT_CONFIG.outputField])}`;
    case NodeType.GITHUB_ISSUE:
      return joinPresent(
        [
          `Created issue${record.issueNumber ? ` #${record.issueNumber}` : ""}`,
          record.issueTitle,
        ],
        ": ",
      );
    case NodeType.NOTION:
      return joinPresent(["Added a page", record.pageTitle], ": ");
    case NodeType.AIRTABLE:
      return "Added a record";
    default:
      return "";
  }
};

export const summarizeStepValue = (
  type: string | null,
  value: unknown,
): string => {
  const main = getMainValue(type, value);
  const record = asRecord(value);
  if (hasBranches(type)) {
    return `The answer was ${record.result === true ? "Yes" : "No"}`;
  }
  if ("httpResponse" in record && record.ok === false) {
    return `Didn't work, but the run went on: ${shorten(String(record.error))}`;
  }
  const preview =
    summarizeTrigger(type, record) ||
    summarizeAction(type, record) ||
    previewValue(main);
  return "httpResponse" in record && typeof record.status === "number"
    ? `Answered with status ${record.status}: ${preview}`
    : preview;
};

export const withoutStepPrefix = (error: string) =>
  error.replace(/^(?:"[^"]{1,60}"|[\w ]{1,30}) (?:node|step): /i, "");
