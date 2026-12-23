"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { StepForm } from "@/features/editor/components/step-form";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import { isWaitSeconds, WAIT_CONFIG } from "./config";
import { type WaitFormValues, waitFormSchema } from "./schema";

export const WaitDialog = ({
  node,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const { seconds } = node.data;
  const form = useForm<WaitFormValues>({
    resolver: zodResolver(
      waitFormSchema.superRefine(refineStep(takenNames, [])),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      seconds: isWaitSeconds(seconds) ? seconds : WAIT_CONFIG.defaultSeconds,
    },
  });

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="Pauses the run, then carries on with the next step."
      toNodeData={(values) => values}
      onClose={onClose}
    >
      <FormField
        control={form.control}
        name="seconds"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Wait for</FormLabel>
            <div className="flex items-center gap-2">
              <FormControl>
                <Input
                  {...field}
                  type="number"
                  inputMode="numeric"
                  min={WAIT_CONFIG.minSeconds}
                  max={WAIT_CONFIG.maxSeconds}
                  step={1}
                  value={Number.isNaN(field.value) ? "" : field.value}
                  onChange={(event) =>
                    field.onChange(event.target.valueAsNumber)
                  }
                  className="w-24"
                />
              </FormControl>
              <span className="text-sm">seconds</span>
            </div>
            <FormDescription>
              From {WAIT_CONFIG.minSeconds} to {WAIT_CONFIG.maxSeconds} seconds.
              A longer pause could be lost if the server restarts, so for
              minutes or hours start a second workflow with a Schedule.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath={WAIT_CONFIG.outputField}
      />
    </StepForm>
  );
};
