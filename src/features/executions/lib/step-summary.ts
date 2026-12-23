import {
  getNodeDefinition,
  isTriggerType,
} from "@/features/editor/lib/node-catalog";
import { hasBranches } from "@/features/executions/lib/branches";
import { asRecord } from "@/features/executions/lib/record";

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
};

export const getMainValue = (type: string | null, value: unknown): unknown => {
  const record = asRecord(value);
  if ("httpResponse" in record) return asRecord(record.httpResponse).data;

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
  const preview = previewValue(main);
  return "httpResponse" in record && typeof record.status === "number"
    ? `Answered with status ${record.status}: ${preview}`
    : preview;
};

export const withoutStepPrefix = (error: string) =>
  error.replace(/^[\w ]{1,30} (?:node|step): /i, "");
