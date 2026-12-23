export const CONDITION_OPERATORS = [
  { id: "is", label: "is", short: "is", needsCompare: true },
  { id: "is_not", label: "is not", short: "is not", needsCompare: true },
  {
    id: "contains",
    label: "contains",
    short: "contains",
    needsCompare: true,
  },
  {
    id: "not_contains",
    label: "does not contain",
    short: "doesn't contain",
    needsCompare: true,
  },
  {
    id: "starts_with",
    label: "starts with",
    short: "starts with",
    needsCompare: true,
  },
  {
    id: "greater_than",
    label: "is greater than",
    short: ">",
    needsCompare: true,
  },
  { id: "less_than", label: "is less than", short: "<", needsCompare: true },
  { id: "is_empty", label: "is empty", short: "is empty", needsCompare: false },
  {
    id: "is_not_empty",
    label: "is not empty",
    short: "is not empty",
    needsCompare: false,
  },
  { id: "is_true", label: "is true", short: "is true", needsCompare: false },
  { id: "is_false", label: "is false", short: "is false", needsCompare: false },
] as const;

export type ConditionOperator = (typeof CONDITION_OPERATORS)[number]["id"];

export type ConditionRule = {
  value: string;
  operator: ConditionOperator;
  compare: string;
};

export const MAX_CONDITION_RULES = 20;

export const getConditionOperator = (id: unknown) =>
  CONDITION_OPERATORS.find((operator) => operator.id === id);

export const isNumberOperator = (id: unknown) =>
  id === "greater_than" || id === "less_than";

const text = (value: unknown) => (typeof value === "string" ? value : "");

export const readConditionRules = (value: unknown): ConditionRule[] =>
  (Array.isArray(value) ? value.slice(0, MAX_CONDITION_RULES) : []).flatMap(
    (rule) => {
      const operator = getConditionOperator(rule?.operator);
      return operator
        ? [
            {
              value: text(rule.value),
              operator: operator.id,
              compare: text(rule.compare),
            },
          ]
        : [];
    },
  );

export const getConditionProblem = (value: unknown): string | null => {
  if (Array.isArray(value) && value.length > MAX_CONDITION_RULES) {
    return `Use up to ${MAX_CONDITION_RULES} checks`;
  }
  const rules = readConditionRules(value);
  const isUnreadable = Array.isArray(value) && value.length !== rules.length;
  if (
    rules.length === 0 ||
    isUnreadable ||
    rules.some((rule) => !rule.value.trim())
  ) {
    return "Choose what to check";
  }
  const isIncomplete = rules.some(
    (rule) =>
      getConditionOperator(rule.operator)?.needsCompare && !rule.compare.trim(),
  );
  return isIncomplete ? "Fill in what to compare with" : null;
};

const toPlainText = (template: string) =>
  template.replace(/\{\{\{?\s*(?:json\s+)?([^{}]*?)\s*\}?\}\}/g, "$1").trim();

export const summarizeCondition = (value: unknown) => {
  const [first, ...rest] = readConditionRules(value);
  if (!first?.value.trim()) return "";
  const operator = getConditionOperator(first.operator);
  return [
    toPlainText(first.value),
    operator?.short,
    operator?.needsCompare ? toPlainText(first.compare) : "",
    rest.length > 0 ? `+${rest.length} more` : "",
  ]
    .filter(Boolean)
    .join(" ");
};
