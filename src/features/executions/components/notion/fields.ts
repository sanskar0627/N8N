import {
  parseDate,
  parseNumber,
  parseYesNo,
  splitList,
} from "@/features/executions/lib/plain-values";
import { asRecord } from "@/features/executions/lib/record";
import type { ServiceField } from "@/features/executions/lib/step-fields";

const TEXT_CHUNK = 2_000;
const MAX_CHUNKS = 100;
const MAX_LISTED_OPTIONS = 8;
const MAX_BLOCKS = 100;

const text = (value: unknown) => (typeof value === "string" ? value : "");

const HINTS: Record<string, string> = {
  title: "The name of the page",
  rich_text: "",
  number: "A number, such as 25.5",
  checkbox: "Yes or no",
  date: "A date, such as 2026-01-31",
  url: "A web address",
  email: "An email address",
  phone_number: "A phone number",
};

const describeOptions = (type: string, settings: unknown) => {
  const { options } = asRecord(settings);
  const names = (Array.isArray(options) ? options : [])
    .map((option) => text(asRecord(option).name))
    .filter(Boolean);
  const listed = names.slice(0, MAX_LISTED_OPTIONS).join(", ");
  const choices = listed
    ? `${listed}${names.length > MAX_LISTED_OPTIONS ? " and more" : ""}`
    : "";
  if (type === "status") return choices && `One of: ${choices}`;
  const start = type === "multi_select" ? "Separate with commas. " : "";
  return `${start}${choices ? `For example: ${choices}. ` : ""}Anything new is added to the list`;
};

const OPTION_TYPES = ["select", "status", "multi_select"];

export const readNotionFields = (
  properties: unknown,
): { fields: ServiceField[]; unsupported: string[] } => {
  const fields: ServiceField[] = [];
  const unsupported: string[] = [];

  for (const [key, value] of Object.entries(asRecord(properties))) {
    const property = asRecord(value);
    const type = text(property.type);
    const name = text(property.name) || key;
    if (type in HINTS || OPTION_TYPES.includes(type)) {
      fields.push({
        id: text(property.id) || name,
        name,
        type,
        hint: HINTS[type] ?? describeOptions(type, property[type]),
        ...(type === "title" ? { isRequired: true } : {}),
      });
    } else {
      unsupported.push(name);
    }
  }

  return {
    fields: fields.sort(
      (a, b) =>
        Number(b.isRequired ?? false) - Number(a.isRequired ?? false) ||
        a.name.localeCompare(b.name),
    ),
    unsupported: unsupported.sort((a, b) => a.localeCompare(b)),
  };
};

const cutText = (value: string) => {
  const chunks: string[] = [];
  let rest = value;
  while (rest && chunks.length < MAX_CHUNKS) {
    const isSplitPair =
      rest.length > TEXT_CHUNK && /[\uD800-\uDBFF]/.test(rest[TEXT_CHUNK - 1]);
    const end = isSplitPair ? TEXT_CHUNK - 1 : TEXT_CHUNK;
    chunks.push(rest.slice(0, end));
    rest = rest.slice(end);
  }
  return chunks;
};

const toRichText = (value: string) =>
  cutText(value).map((content) => ({ type: "text", text: { content } }));

export class FieldValueError extends Error {}

const shorten = (value: string) =>
  value.length > 60 ? `${value.slice(0, 60).toWellFormed()}…` : value;

export const refuseValue = (name: string, needed: string, value: string) =>
  new FieldValueError(
    `"${name}" needs ${needed}, but got "${shorten(value)}".`,
  );

export const toNotionValue = (
  { name, type }: { name: string; type: string },
  value: string,
): Record<string, unknown> => {
  switch (type) {
    case "title":
    case "rich_text":
      return { [type]: toRichText(value) };
    case "number": {
      const number = parseNumber(value);
      if (number === null) throw refuseValue(name, "a number", value);
      return { number };
    }
    case "checkbox": {
      const checkbox = parseYesNo(value);
      if (checkbox === null) throw refuseValue(name, "yes or no", value);
      return { checkbox };
    }
    case "date": {
      const start = parseDate(value);
      if (!start) {
        throw refuseValue(name, "a date such as 2026-01-31", value);
      }
      return { date: { start } };
    }
    case "select":
    case "status":
      return { [type]: { name: value } };
    case "multi_select":
      return {
        multi_select: splitList(value)
          .slice(0, 100)
          .map((option) => ({ name: option })),
      };
    default:
      return { [type]: value };
  }
};

export const toNotionBlocks = (content: string) => {
  const paragraphs = content
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/^\n+/, "").trimEnd())
    .filter(Boolean);
  const kept = paragraphs.slice(0, MAX_BLOCKS - 1);
  const rest = paragraphs.slice(MAX_BLOCKS - 1).join("\n\n");

  return [...kept, ...(rest ? [rest] : [])].map((paragraph) => ({
    object: "block",
    type: "paragraph",
    paragraph: { rich_text: toRichText(paragraph) },
  }));
};
