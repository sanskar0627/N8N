import {
  parseDate,
  parseNumber,
  parseYesNo,
  splitList,
} from "@/features/executions/lib/plain-values";
import { asRecord } from "@/features/executions/lib/record";
import type { ServiceField } from "@/features/executions/lib/step-fields";
import { refuseValue } from "../notion/fields";

const MAX_LISTED_OPTIONS = 8;

const text = (value: unknown) => (typeof value === "string" ? value : "");

const HINTS: Record<string, string> = {
  singleLineText: "",
  multilineText: "",
  richText: "",
  email: "An email address",
  url: "A web address",
  phoneNumber: "A phone number",
  number: "A number, such as 25.5",
  currency: "An amount without a currency sign, such as 25.50",
  percent: "A percentage, such as 50%",
  duration: "A number of seconds",
  rating: "A whole number",
  checkbox: "Yes or no",
  date: "A date, such as 2026-01-31",
  dateTime: "A date and time, such as 2026-01-31 09:00",
  singleSelect: "",
  multipleSelects: "Separate with commas",
  multipleRecordLinks: "Names of records in the linked table, with commas",
};

const describeField = (type: string, options: unknown) => {
  const { choices } = asRecord(options);
  const names = (Array.isArray(choices) ? choices : [])
    .map((choice) => text(asRecord(choice).name))
    .filter(Boolean);
  const listed = names.slice(0, MAX_LISTED_OPTIONS).join(", ");
  return [
    HINTS[type],
    listed &&
      `For example: ${listed}${names.length > MAX_LISTED_OPTIONS ? " and more" : ""}`,
  ]
    .filter(Boolean)
    .join(". ");
};

export const readAirtableFields = (table: Record<string, unknown>) => {
  const primaryId = text(table.primaryFieldId);
  const fields: ServiceField[] = [];
  const unsupported: string[] = [];
  for (const entry of Array.isArray(table.fields) ? table.fields : []) {
    const { id, name, type, options } = asRecord(entry);
    if (!text(name)) continue;
    if (!(text(type) in HINTS)) {
      unsupported.push(text(name));
      continue;
    }
    fields.push({
      id: text(id),
      name: text(name),
      type: text(type),
      hint: describeField(text(type), options),
    });
  }
  return {
    fields: fields.sort(
      (a, b) => Number(b.id === primaryId) - Number(a.id === primaryId),
    ),
    unsupported,
  };
};

const readNumber = (type: string, value: string) => {
  const isPercent = type === "percent" && value.endsWith("%");
  const number = parseNumber(isPercent ? value.slice(0, -1).trim() : value);
  if (number === null || !isPercent) return number;
  return Number((number / 100).toPrecision(15));
};

export const toAirtableValue = (
  { name, type }: { name: string; type: string },
  value: string,
): unknown => {
  switch (type) {
    case "number":
    case "currency":
    case "percent":
    case "duration":
    case "rating": {
      const number = readNumber(type, value);
      if (number === null) throw refuseValue(name, "a number", value);
      return number;
    }
    case "checkbox": {
      const isChecked = parseYesNo(value);
      if (isChecked === null) throw refuseValue(name, "yes or no", value);
      return isChecked;
    }
    case "date":
    case "dateTime": {
      const date = parseDate(value);
      if (!date) throw refuseValue(name, "a date such as 2026-01-31", value);
      return type === "date" ? date.slice(0, 10) : date;
    }
    case "multipleSelects":
    case "multipleRecordLinks":
      return splitList(value);
    default:
      return value;
  }
};
