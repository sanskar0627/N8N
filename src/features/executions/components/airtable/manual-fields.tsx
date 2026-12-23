"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { type UseFormReturn, useFieldArray } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { TemplateField } from "@/features/editor/components/template-field";
import type { VariableGroup } from "@/features/editor/lib/variables";
import { readAirtableLink } from "./config";
import type { AirtableFormValues } from "./schema";

const EMPTY_FIELD = { id: "", name: "", type: "", value: "" };

export const ManualTable = ({
  form,
}: {
  form: UseFormReturn<AirtableFormValues>;
}) => (
  <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
    <FormField
      control={form.control}
      name="baseId"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Base ID, or the table&apos;s link</FormLabel>
          <FormControl>
            <Input
              {...field}
              placeholder="app..."
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => {
                const link = readAirtableLink(event.target.value);
                if (!link) {
                  field.onChange(event);
                  return;
                }
                field.onChange(link.baseId);
                form.setValue("tableId", link.tableId, { shouldDirty: true });
                form.clearErrors(["baseId", "tableId"]);
              }}
            />
          </FormControl>
          <FormDescription>
            Open the table in Airtable and paste its address here.
          </FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
    <FormField
      control={form.control}
      name="tableId"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Table name or ID</FormLabel>
          <FormControl>
            <Input
              {...field}
              placeholder="Orders"
              autoComplete="off"
              spellCheck={false}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  </div>
);

export const ManualFields = ({
  form,
  groups,
}: {
  form: UseFormReturn<AirtableFormValues>;
  groups: readonly VariableGroup[];
}) => {
  const rows = useFieldArray({ control: form.control, name: "fields" });
  const { errors } = form.formState;

  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-sm font-medium">What to fill in</legend>
      <p className="text-sm text-muted-foreground">
        Write each field&apos;s name exactly as it is in Airtable.
      </p>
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
                    aria-label={`Field ${index + 1} name`}
                    placeholder="Field name"
                    autoComplete="off"
                    onChange={(event) => {
                      field.onChange(event);
                      form.setValue(`fields.${index}.id`, "");
                      form.setValue(`fields.${index}.type`, "");
                    }}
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
              label={`Field ${index + 1} value`}
              placeholder="Text or data"
              groups={groups}
              compact
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove field ${index + 1}`}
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
        onClick={() => rows.append(EMPTY_FIELD)}
      >
        <PlusIcon aria-hidden />
        Add field
      </Button>
      {rows.fields.length === 0 && errors.fields && (
        <p className="text-sm text-destructive">Fill in at least one field</p>
      )}
    </fieldset>
  );
};
