"use client";

import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import type { EventChoice } from "@/features/triggers/lib/event-choices";

export const ChoiceBox = ({
  label,
  description,
  isChecked,
  onChange,
}: {
  label: string;
  description?: string;
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
}) => {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors duration-150 hover:bg-accent has-data-[state=checked]:border-primary"
    >
      <Checkbox
        id={id}
        checked={isChecked}
        onCheckedChange={(checked) => onChange(checked === true)}
        className="mt-0.5"
      />
      <span className="min-w-0 text-sm">
        <span className="block font-medium">{label}</span>
        {description && (
          <span className="block text-xs text-muted-foreground">
            {description}
          </span>
        )}
      </span>
    </label>
  );
};

export const EventPicker = ({
  choices,
  value,
  onChange,
}: {
  choices: readonly EventChoice[];
  value: readonly string[];
  onChange: (value: string[]) => void;
}) => (
  <>
    <div className="grid gap-2 sm:grid-cols-2">
      {choices.map((choice) => (
        <ChoiceBox
          key={choice.id}
          label={choice.label}
          description={choice.description}
          isChecked={value.includes(choice.id)}
          onChange={(isChecked) =>
            onChange(
              choices
                .map(({ id }) => id)
                .filter((id) =>
                  id === choice.id ? isChecked : value.includes(id),
                ),
            )
          }
        />
      ))}
    </div>
    {value.length === 0 && (
      <p role="alert" className="text-sm text-destructive">
        Choose at least one event
      </p>
    )}
  </>
);
