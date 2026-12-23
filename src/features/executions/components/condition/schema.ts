import { z } from "zod";
import { getTemplateProblem } from "@/features/editor/lib/template-checks";
import { variableNameSchema } from "@/features/executions/lib/variable-name";
import {
  CONDITION_OPERATORS,
  type ConditionOperator,
  type ConditionRule,
  getConditionOperator,
  isNumberOperator,
  MAX_CONDITION_RULES,
} from "./config";

const operatorIds = CONDITION_OPERATORS.map(({ id }) => id) as [
  ConditionOperator,
  ...ConditionOperator[],
];

const ruleSchema = z
  .object({
    value: z.string().trim().min(1, "Choose what to check"),
    operator: z.enum(operatorIds),
    compare: z.string().trim(),
  })
  .superRefine((rule, ctx) => {
    const report = (field: "value" | "compare", message: string) =>
      ctx.addIssue({ code: "custom", path: [field], message });

    const valueProblem = getTemplateProblem(rule.value);
    if (valueProblem) report("value", valueProblem);
    if (!getConditionOperator(rule.operator)?.needsCompare) return;

    if (!rule.compare) {
      report(
        "compare",
        isNumberOperator(rule.operator)
          ? "Enter a number to compare with"
          : 'Enter something to compare with, or pick "is empty" above',
      );
      return;
    }
    const compareProblem = getTemplateProblem(rule.compare);
    if (compareProblem) {
      report("compare", compareProblem);
    } else if (
      isNumberOperator(rule.operator) &&
      !rule.compare.includes("{{") &&
      !/^[+-]?[\d,]*\.?\d+$/.test(rule.compare)
    ) {
      report("compare", "Enter a number, without a currency sign or unit");
    }
  });

export const conditionFormSchema = z.object({
  variableName: variableNameSchema,
  match: z.enum(["all", "any"]),
  matchCase: z.boolean(),
  rules: z.array(ruleSchema).min(1).max(MAX_CONDITION_RULES),
});

export type ConditionFormValues = z.infer<typeof conditionFormSchema>;

export const createRule = (): ConditionRule => ({
  value: "",
  operator: "is",
  compare: "",
});

export const toConditionData = (values: ConditionFormValues) => ({
  ...values,
  rules: values.rules.map((rule) =>
    getConditionOperator(rule.operator)?.needsCompare
      ? rule
      : { ...rule, compare: "" },
  ),
});
