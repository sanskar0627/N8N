"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StepForm } from "@/features/editor/components/step-form";
import { TemplateField } from "@/features/editor/components/template-field";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import {
  CONDITION_OPERATORS,
  getConditionOperator,
  isNumberOperator,
  MAX_CONDITION_RULES,
  readConditionRules,
} from "./config";
import {
  type ConditionFormValues,
  conditionFormSchema,
  createRule,
  toConditionData,
} from "./schema";

const OPERATOR_HELP: Partial<Record<string, string>> = {
  is_true: "True, yes, on and 1 count as true.",
  is_false: "False, no, off, 0 and a blank value count as false.",
  greater_than: "Both sides need to be numbers. Anything else gives No.",
  less_than: "Both sides need to be numbers. Anything else gives No.",
};

export const ConditionDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const savedRules = readConditionRules(node.data.rules);
  const form = useForm<ConditionFormValues>({
    resolver: zodResolver(
      conditionFormSchema.superRefine(refineStep(takenNames, [])),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      match: node.data.match === "any" ? "any" : "all",
      matchCase: node.data.matchCase === true,
      rules: savedRules.length > 0 ? savedRules : [createRule()],
    },
  });
  const rows = useFieldArray({ control: form.control, name: "rules" });
  const rules = form.watch("rules");
  const match = form.watch("match");
  const hasSeveral = rows.fields.length > 1;

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="The run follows Yes when this is true, and No when it isn't."
      toNodeData={toConditionData}
      onClose={onClose}
    >
      <fieldset className="space-y-3">
        <legend className="mb-3 text-sm font-medium">
          Continue on Yes only if
        </legend>

        {hasSeveral && (
          <FormField
            control={form.control}
            name="match"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  aria-label="How many of these must be true"
                  className="w-full sm:w-72"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All of these are true</SelectItem>
                  <SelectItem value="any">
                    At least one of these is true
                  </SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        )}

        {rows.fields.map((row, index) => {
          const rule = rules[index] ?? row;
          const needsCompare = getConditionOperator(
            rule.operator,
          )?.needsCompare;
          const isFixedText =
            rule.value.trim() !== "" && !rule.value.includes("{{");

          return (
            <div key={row.id} className="space-y-3">
              {index > 0 && (
                <p className="text-xs font-medium text-muted-foreground">
                  {match === "any" ? "or" : "and"}
                </p>
              )}
              <fieldset
                aria-label={`Rule ${index + 1}`}
                className="min-w-0 space-y-4 rounded-md border p-3 sm:p-4"
              >
                {hasSeveral && (
                  <div className="-mt-1 flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-muted-foreground">
                      Rule {index + 1}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove rule ${index + 1}`}
                      onClick={() => rows.remove(index)}
                      className="-mr-1.5 text-muted-foreground hover:text-destructive pointer-coarse:size-10"
                    >
                      <Trash2Icon aria-hidden />
                    </Button>
                  </div>
                )}
                <TemplateField
                  control={form.control}
                  name={`rules.${index}.value`}
                  label="What to check"
                  placeholder="Click Insert data to pick a value"
                  groups={groups}
                />
                {isFixedText && (
                  <p className="text-sm text-amber-700">
                    This is fixed text, so the answer is the same every time.
                    Use Insert data to check something from an earlier step.
                  </p>
                )}
                <FormField
                  control={form.control}
                  name={`rules.${index}.operator`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>How to check it</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(operator) => {
                          field.onChange(operator);
                          form.clearErrors(`rules.${index}.compare`);
                        }}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {CONDITION_OPERATORS.map((operator) => (
                            <SelectItem key={operator.id} value={operator.id}>
                              {operator.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {OPERATOR_HELP[rule.operator] && (
                        <FormDescription>
                          {OPERATOR_HELP[rule.operator]}
                        </FormDescription>
                      )}
                    </FormItem>
                  )}
                />
                {needsCompare && (
                  <TemplateField
                    control={form.control}
                    name={`rules.${index}.compare`}
                    label="Compare with"
                    placeholder={
                      isNumberOperator(rule.operator) ? "100" : "urgent"
                    }
                    groups={groups}
                  />
                )}
              </fieldset>
            </div>
          );
        })}

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={rows.fields.length >= MAX_CONDITION_RULES}
          onClick={() => rows.append(createRule())}
        >
          <PlusIcon aria-hidden />
          Add another rule
        </Button>
      </fieldset>

      <FormField
        control={form.control}
        name="matchCase"
        render={({ field }) => (
          <FormItem className="grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1">
            <FormControl>
              <Checkbox
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
            </FormControl>
            <FormLabel>Capital letters must match</FormLabel>
            <FormDescription className="col-start-2">
              {field.value
                ? '"Urgent" and "urgent" are different.'
                : '"Urgent" and "urgent" are the same.'}{" "}
              Numbers are compared as numbers, so 5 is the same as 5.0.
            </FormDescription>
          </FormItem>
        )}
      />

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath="matched"
      />
    </StepForm>
  );
};
