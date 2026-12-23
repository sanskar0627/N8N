"use client";

import { useEffect, useState } from "react";
import {
  type Control,
  type FieldPath,
  type FieldValues,
  useWatch,
} from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { VariableGroup } from "@/features/editor/lib/variables";
import {
  mergeServiceFields,
  type ServiceField,
  type StepField,
} from "@/features/executions/lib/step-fields";
import { TemplateField } from "./template-field";

const SHOWN_AT_FIRST = 6;
const countShown = (fields: readonly StepField[]) =>
  Math.max(
    SHOWN_AT_FIRST,
    fields.findLastIndex((field) => field.value.trim()) + 1,
  );

const LONG_TYPES = ["rich_text", "multilineText", "richText"];

interface ServiceFieldsProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  title: string;
  known: { fields: ServiceField[]; unsupported: string[] } | undefined;
  isLoading: boolean;
  service: string;
  groups: readonly VariableGroup[];
  onLoad: (fields: StepField[]) => void;
}

export const ServiceFields = <T extends FieldValues>({
  control,
  name,
  title,
  known,
  isLoading,
  service,
  groups,
  onLoad,
}: ServiceFieldsProps<T>) => {
  const fields: StepField[] = useWatch({ control, name }) ?? [];
  const [mergedWith, setMergedWith] = useState<typeof known>();
  const [removed, setRemoved] = useState<string[]>([]);
  const [shownCount, setShownCount] = useState(() => countShown(fields));

  useEffect(() => {
    if (!known || known === mergedWith) return;
    const merged = mergeServiceFields(fields, known.fields);
    setMergedWith(known);
    setRemoved(merged.removed.map((field) => field.name));
    setShownCount(countShown(merged.fields));
    onLoad(merged.fields);
  }, [fields, known, mergedWith, onLoad]);

  if (isLoading && fields.length === 0) {
    return (
      <div aria-busy className="space-y-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    );
  }
  if (fields.length === 0) return null;

  const hints = new Map(known?.fields.map((field) => [field.id, field]));
  const hiddenCount = fields.length - shownCount;

  return (
    <fieldset className="space-y-5 rounded-md border p-3 sm:p-4">
      <legend className="px-1 text-sm font-medium">{title}</legend>
      <p className="-mt-2 text-sm text-muted-foreground">
        Fill in what you need and leave the rest empty.
      </p>
      {removed.length > 0 && (
        <p className="text-sm text-amber-700">
          No longer in {service}, so they were left out: {removed.join(", ")}.
        </p>
      )}
      {fields.slice(0, shownCount).map((field, index) => (
        <TemplateField
          key={field.id}
          control={control}
          name={`${name}.${index}.value` as FieldPath<T>}
          label={field.name}
          groups={groups}
          multiline={LONG_TYPES.includes(field.type)}
          className={LONG_TYPES.includes(field.type) ? "min-h-16" : undefined}
          description={hints.get(field.id)?.hint || undefined}
        />
      ))}
      {hiddenCount > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShownCount(fields.length)}
        >
          Show {hiddenCount} more
        </Button>
      )}
      {known && known.unsupported.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Not filled in from here: {known.unsupported.join(", ")}.
        </p>
      )}
    </fieldset>
  );
};
