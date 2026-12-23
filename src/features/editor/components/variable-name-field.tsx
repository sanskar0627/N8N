"use client";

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

export const VariableNameField = <T extends FieldValues>({
  control,
  name,
  outputPath,
}: {
  control: Control<T>;
  name: FieldPath<T>;
  outputPath: string;
}) => (
  <FormField
    control={control}
    name={name}
    render={({ field }) => (
      <FormItem>
        <FormLabel>Variable name</FormLabel>
        <FormControl>
          <Input
            {...field}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="font-mono"
          />
        </FormControl>
        <FormDescription>
          Later steps read this step&apos;s result as{" "}
          <code className="break-all">
            {`{{${field.value || "name"}.${outputPath}}}`}
          </code>
        </FormDescription>
        <FormMessage />
      </FormItem>
    )}
  />
);
