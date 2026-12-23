"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, XIcon } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { StepForm } from "@/features/editor/components/step-form";
import { TemplateField } from "@/features/editor/components/template-field";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import {
  readSetData,
  SET_DATA_CONFIG,
  type SetDataMode,
  toFieldPath,
} from "./config";
import { type SetDataFormValues, setDataFormSchema, toSetData } from "./schema";

const MODES: { mode: SetDataMode; label: string }[] = [
  { mode: "text", label: "One text" },
  { mode: "fields", label: "List of values" },
];

export const SetDataDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const saved = readSetData(node.data);
  const form = useForm<SetDataFormValues>({
    resolver: zodResolver(
      setDataFormSchema.superRefine(refineStep(takenNames, [])),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      mode: saved.mode,
      content: saved.content,
      fields: saved.fields,
    },
  });
  const rows = useFieldArray({ control: form.control, name: "fields" });
  const mode = form.watch("mode");
  const firstName = form.watch("fields.0.name")?.trim();

  const changeMode = (next: string) => {
    if (!next) return;
    form.setValue("mode", next as SetDataMode, { shouldDirty: true });
    form.clearErrors();
    if (next === "fields" && rows.fields.length === 0) {
      rows.append({ name: "", value: "" });
    }
  };

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="Put together text or values from earlier steps, for a report or for the next steps."
      toNodeData={toSetData}
      onClose={onClose}
    >
      <ToggleGroup
        type="single"
        variant="outline"
        value={mode}
        onValueChange={changeMode}
        aria-label="What to write"
        className="w-full sm:w-fit"
      >
        {MODES.map(({ mode, label }) => (
          <ToggleGroupItem key={mode} value={mode} className="flex-1 px-4">
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {mode === "text" ? (
        <TemplateField
          control={form.control}
          name="content"
          label="Text"
          placeholder={"Good morning!\nIt is ... degrees outside."}
          multiline
          groups={groups}
          className="min-h-40"
          description="Click Insert data to add a result from an earlier step."
        />
      ) : (
        <fieldset className="space-y-3">
          <legend className="mb-3 text-sm font-medium">Values</legend>
          {rows.fields.map((row, index) => (
            <div
              key={row.id}
              className="grid grid-cols-[1fr_auto] items-start gap-2 max-sm:border-b max-sm:pb-3 sm:grid-cols-[2fr_3fr_auto]"
            >
              <FormField
                control={form.control}
                name={`fields.${index}.name`}
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input
                        {...field}
                        aria-label={`Value ${index + 1} name`}
                        placeholder="Name, such as City"
                        maxLength={SET_DATA_CONFIG.maxFieldName}
                        autoComplete="off"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="min-w-0 max-sm:order-3 max-sm:col-span-2">
                <TemplateField
                  control={form.control}
                  name={`fields.${index}.value`}
                  label={`Value ${index + 1}`}
                  placeholder="Text or data"
                  groups={groups}
                  multiline
                  compact
                  className="min-h-9 py-1.5"
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove value ${index + 1}`}
                onClick={() => rows.remove(index)}
                className="text-muted-foreground hover:text-destructive"
              >
                <XIcon aria-hidden />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={rows.fields.length >= SET_DATA_CONFIG.maxFields}
            onClick={() => rows.append({ name: "", value: "" })}
          >
            <PlusIcon aria-hidden />
            Add value
          </Button>
          {form.formState.errors.fields?.root?.message ||
          form.formState.errors.fields?.message ? (
            <p className="text-sm text-destructive">Add at least one value</p>
          ) : null}
        </fieldset>
      )}

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath={
          mode === "text"
            ? SET_DATA_CONFIG.textField
            : toFieldPath(firstName || "City")
        }
      />
    </StepForm>
  );
};
