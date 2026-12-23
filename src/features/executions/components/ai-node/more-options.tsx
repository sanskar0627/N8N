"use client";

import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { type AiNodeFormValues, MAX_ANSWER_TOKENS } from "./schema";

const NUMBER_FIELDS = [
  {
    name: "temperature",
    label: "Creativity",
    description:
      "0 is precise, 1 is creative. Some newer models don't accept this.",
    min: 0,
    step: 0.1,
  },
  {
    name: "maxOutputTokens",
    label: "Longest answer",
    description: "In tokens. 1,000 is about 750 words.",
    min: 16,
    max: MAX_ANSWER_TOKENS,
    step: 1,
  },
] as const;

export const MoreOptions = ({
  form,
  maxTemperature,
}: {
  form: UseFormReturn<AiNodeFormValues>;
  maxTemperature: number;
}) => {
  const [isOpen, setIsOpen] = useState(() => {
    const { temperature, maxOutputTokens, answerAsJson } = form.getValues();
    return (
      temperature !== undefined ||
      maxOutputTokens !== undefined ||
      answerAsJson === true
    );
  });
  const { errors } = form.formState;
  const hasError = Boolean(errors.temperature || errors.maxOutputTokens);

  return (
    <Collapsible open={isOpen || hasError} onOpenChange={setIsOpen}>
      <CollapsibleTrigger className="group flex cursor-pointer items-center gap-1 rounded-sm text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:py-2">
        <ChevronRightIcon
          aria-hidden
          className="size-4 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-90 motion-reduce:transition-none"
        />
        More options
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-5 pt-4">
        <FormField
          control={form.control}
          name="answerAsJson"
          render={({ field }) => (
            <FormItem className="flex items-start gap-2.5">
              <FormControl>
                <Checkbox
                  checked={field.value === true}
                  onCheckedChange={(checked) =>
                    field.onChange(checked === true)
                  }
                />
              </FormControl>
              <div className="space-y-1">
                <FormLabel>Answer as JSON</FormLabel>
                <FormDescription>
                  Later steps can then use each value on its own. Name the
                  fields you want in the prompt.
                </FormDescription>
              </div>
            </FormItem>
          )}
        />
        <div className="grid items-start gap-5 sm:grid-cols-2">
          {NUMBER_FIELDS.map(({ name, label, description, ...limits }) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field: { value, onChange, ...field } }) => (
                <FormItem>
                  <FormLabel>{label}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      {...limits}
                      max={name === "temperature" ? maxTemperature : undefined}
                      type="number"
                      inputMode="decimal"
                      placeholder="Up to the model"
                      value={value ?? ""}
                      onChange={({ target }) =>
                        onChange(
                          target.value === ""
                            ? undefined
                            : target.valueAsNumber,
                        )
                      }
                    />
                  </FormControl>
                  <FormDescription>{description}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};
