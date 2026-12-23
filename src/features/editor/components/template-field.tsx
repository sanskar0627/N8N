"use client";

import { type ReactNode, useRef } from "react";
import type { Control, FieldPath, FieldValues } from "react-hook-form";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  getUnknownVariables,
  type VariableGroup,
} from "@/features/editor/lib/variables";
import { cn } from "@/lib/utils";
import { VariablePicker } from "./variable-picker";

interface TemplateFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  placeholder?: string;
  description?: ReactNode;
  groups: readonly VariableGroup[];
  multiline?: boolean;
  compact?: boolean;
  className?: string;
}

export const TemplateField = <T extends FieldValues>({
  control,
  name,
  label,
  placeholder,
  description,
  groups,
  multiline = false,
  compact = false,
  className,
}: TemplateFieldProps<T>) => {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const value: string = field.value ?? "";
        const unknown = value.includes("{{")
          ? getUnknownVariables(value, groups)
          : [];

        const insert = (token: string) => {
          const input = inputRef.current;
          const start = input?.selectionStart ?? value.length;
          const end = input?.selectionEnd ?? value.length;
          field.onChange(value.slice(0, start) + token + value.slice(end));

          const argument = token.match(/"([^"]+)"/);
          const selectFrom = argument
            ? start + token.indexOf(argument[0]) + 1
            : start + token.length;
          const selectTo = argument
            ? selectFrom + argument[1].length
            : selectFrom;
          requestAnimationFrame(() => {
            input?.focus();
            input?.setSelectionRange(selectFrom, selectTo);
          });
        };

        const fieldProps = {
          ...field,
          value,
          placeholder,
          "aria-label": compact ? label : undefined,
          ref: (element: HTMLInputElement | HTMLTextAreaElement | null) => {
            inputRef.current = element;
            field.ref(element);
          },
        };
        const picker = (
          <VariablePicker
            groups={groups}
            onInsert={insert}
            fieldLabel={label}
            iconOnly={compact}
          />
        );
        const control = (
          <FormControl>
            {multiline ? (
              <Textarea
                {...fieldProps}
                className={cn("min-h-28 resize-y", className)}
              />
            ) : (
              <Input {...fieldProps} className={className} />
            )}
          </FormControl>
        );

        return (
          <FormItem className={compact ? "min-w-0 flex-1" : undefined}>
            {compact ? (
              <div className="flex gap-1">
                {control}
                {picker}
              </div>
            ) : (
              <>
                <div className="flex min-h-6 items-center justify-between gap-2">
                  <FormLabel>{label}</FormLabel>
                  {picker}
                </div>
                {control}
              </>
            )}
            {description && <FormDescription>{description}</FormDescription>}
            {unknown.length > 0 && (
              <p className="text-sm text-amber-700">
                No earlier step provides{" "}
                {unknown.map((variable) => `"${variable}"`).join(", ")}, so it
                will be empty.
              </p>
            )}
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
};
