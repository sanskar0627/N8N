import { asRecord } from "@/features/executions/lib/record";
import { resolveTemplate } from "@/features/executions/lib/template";
import {
  collectTemplateReferences,
  formatVariablePath,
} from "@/features/executions/lib/template-variables";
import {
  describeMissingValue,
  readPath,
} from "@/features/executions/lib/template-warnings";
import type { WorkflowContext } from "@/features/executions/types";
import {
  type ConditionRule,
  getConditionOperator,
  isNumberOperator,
  readConditionRules,
} from "./config";

const SINGLE_VALUE = /^\{\{\{?\s*(?:json\s+)?[^\s{}]+\s*\}?\}\}$/;
const PLAIN_NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d{1,3})?$/i;
const GROUPED_NUMBER = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/;
const MAX_EXACT_DIGITS = 15;
const TRUE_WORDS = new Set(["true", "yes", "y", "on", "1"]);
const FALSE_WORDS = new Set(["false", "no", "n", "off", "0", ""]);

const toText = (value: unknown): string => {
  if (value === undefined || value === null) return "";
  if (typeof value !== "object") return String(value);
  return Object.keys(value).length === 0 ? "" : JSON.stringify(value);
};

const getSinglePath = (template: string) => {
  if (!SINGLE_VALUE.test(template)) return null;
  try {
    const references = collectTemplateReferences(template);
    return references.length === 1 ? references[0].parts : null;
  } catch {
    return null;
  }
};

const resolveValue = (
  template: string,
  context: WorkflowContext,
  field: string,
) => {
  const path = getSinglePath(template.trim());
  return (
    path
      ? toText(readPath(context, path))
      : resolveTemplate(template, context, field)
  ).trim();
};

const parseNumber = (value: string) => {
  if (PLAIN_NUMBER.test(value)) return Number(value);
  return GROUPED_NUMBER.test(value) ? Number(value.replaceAll(",", "")) : null;
};

const LEADING_ZERO = /^[+-]?0\d/;

const isExactNumber = (value: string) =>
  !LEADING_ZERO.test(value) &&
  value.replace(/\D/g, "").length <= MAX_EXACT_DIGITS;

const isSame = (value: string, compare: string) => {
  if (value === compare) return true;
  const [first, second] = [parseNumber(value), parseNumber(compare)];
  return (
    first !== null &&
    first === second &&
    isExactNumber(value) &&
    isExactNumber(compare)
  );
};

const compareNumbers = (
  value: string,
  compare: string,
  matches: (first: number, second: number) => boolean,
) => {
  const [first, second] = [parseNumber(value), parseNumber(compare)];
  return first !== null && second !== null && matches(first, second);
};

const MAX_WORD_LENGTH = 20;

const toWord = (value: string) =>
  value.length > MAX_WORD_LENGTH
    ? value
    : value.toLowerCase().replace(/[.!]+$/, "");

const matchesRule = (
  rule: ConditionRule,
  context: WorkflowContext,
  matchCase: boolean,
) => {
  const normalize = (value: string) =>
    matchCase ? value : value.toLowerCase();
  const value = normalize(resolveValue(rule.value, context, "condition"));
  const compare = getConditionOperator(rule.operator)?.needsCompare
    ? normalize(resolveValue(rule.compare, context, "condition"))
    : "";

  switch (rule.operator) {
    case "is":
      return isSame(value, compare);
    case "is_not":
      return !isSame(value, compare);
    case "contains":
      return compare !== "" && value.includes(compare);
    case "not_contains":
      return compare === "" || !value.includes(compare);
    case "starts_with":
      return compare !== "" && value.startsWith(compare);
    case "greater_than":
      return compareNumbers(value, compare, (first, second) => first > second);
    case "less_than":
      return compareNumbers(value, compare, (first, second) => first < second);
    case "is_empty":
      return value === "";
    case "is_not_empty":
      return value !== "";
    case "is_true":
      return TRUE_WORDS.has(toWord(value));
    case "is_false":
      return FALSE_WORDS.has(toWord(value));
  }
};

export const evaluateCondition = (
  data: { rules?: unknown; match?: unknown; matchCase?: unknown },
  context: WorkflowContext,
) => {
  const matches = (rule: ConditionRule) =>
    matchesRule(rule, context, data.matchCase === true);
  const rules = readConditionRules(data.rules);
  return data.match === "any" ? rules.some(matches) : rules.every(matches);
};

const shorten = (value: string) =>
  value.length > 40 ? `${value.slice(0, 40).toWellFormed()}…` : value;

export const findConditionWarnings = (
  node: { data?: unknown },
  context: WorkflowContext,
  skippedNames: readonly string[] = [],
): string[] => {
  const data = asRecord(node.data);
  const label =
    typeof data.variableName === "string" ? data.variableName : "Condition";
  const warnings = new Set<string>();

  for (const rule of readConditionRules(data.rules)) {
    const operator = getConditionOperator(rule.operator);
    if (rule.operator === "is_empty" || rule.operator === "is_not_empty") {
      continue;
    }

    const templates = [rule.value, operator?.needsCompare ? rule.compare : ""];
    for (const template of templates) {
      try {
        for (const { parts, optional } of collectTemplateReferences(template)) {
          if (!optional && readPath(context, parts) === undefined) {
            warnings.add(
              `${label}: ${describeMissingValue(parts, skippedNames)}`,
            );
          }
        }
        const value = resolveValue(template, context, "condition");
        if (
          isNumberOperator(rule.operator) &&
          value !== "" &&
          parseNumber(value) === null
        ) {
          const source = getSinglePath(template.trim());
          warnings.add(
            `${label}: ${source ? `{{${formatVariablePath(source)}}}` : "a value"} is "${shorten(value)}", which is not a number, so "${operator?.label}" did not match`,
          );
        }
      } catch {}
    }
  }

  return [...warnings];
};
