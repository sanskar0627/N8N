"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_STEP_NAME } from "@/features/editor/lib/step-name";

export const STEP_FORM_ID = "step-settings";

type StepNameState = {
  value: string;
  placeholder: string;
  isDirty: boolean;
  setValue: (value: string) => void;
  discard: () => void;
};

const StepNameContext = createContext<StepNameState | null>(null);

export const useStepNameField = () => useContext(StepNameContext);

export const StepNameProvider = ({
  initialValue,
  placeholder,
  children,
}: {
  initialValue: string;
  placeholder: string;
  children: (getName: () => string) => ReactNode;
}) => {
  const [value, setValue] = useState(initialValue);
  const isDiscarded = useRef(false);
  const state = useMemo(
    () => ({
      value,
      placeholder,
      isDirty: value.trim() !== initialValue,
      setValue,
      discard: () => {
        isDiscarded.current = true;
      },
    }),
    [initialValue, placeholder, value],
  );
  return (
    <StepNameContext value={state}>
      {children(() => (isDiscarded.current ? initialValue : value))}
    </StepNameContext>
  );
};

export const StepNameField = () => {
  const id = useId();
  const field = useStepNameField();
  if (!field) return null;

  return (
    <div data-step-name className="mt-2 flex items-center gap-3">
      <Label htmlFor={id}>Name</Label>
      <Input
        id={id}
        form={STEP_FORM_ID}
        value={field.value}
        placeholder={field.placeholder}
        maxLength={MAX_STEP_NAME}
        autoComplete="off"
        onChange={(event) => field.setValue(event.target.value)}
        className="h-8 max-w-sm"
      />
    </div>
  );
};
