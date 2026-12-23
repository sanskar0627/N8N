"use client";

import type { ReactNode } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useEditor } from "@/features/editor/context";
import { getNodeDefinition } from "@/features/editor/lib/node-catalog";
import { toStepNameData } from "@/features/editor/lib/step-name";
import { NodeDialog, NodeDialogBody, NodeDialogFooter } from "./node-dialog";
import { STEP_FORM_ID, useStepNameField } from "./step-name-field";

interface StepFormProps<T extends FieldValues> {
  form: UseFormReturn<T>;
  nodeId: string;
  nodeType: string | undefined;
  description: string;
  toNodeData: (values: T) => Record<string, unknown>;
  onClose: () => void;
  hasDraft?: boolean;
  onDraftLeft?: () => void;
  children: ReactNode;
}

export const StepForm = <T extends FieldValues>({
  form,
  nodeId,
  nodeType,
  description,
  toNodeData,
  onClose,
  hasDraft = false,
  onDraftLeft,
  children,
}: StepFormProps<T>) => {
  const { updateNodeData, saveWithFeedback } = useEditor();
  const definition = getNodeDefinition(nodeType);

  const stepName = useStepNameField();

  const apply = (values: T) => {
    if (hasDraft) {
      onDraftLeft?.();
      return false;
    }
    updateNodeData(nodeId, {
      ...toNodeData(values),
      ...(stepName ? toStepNameData(stepName.value) : {}),
    });
    onClose();
    return true;
  };

  return (
    <NodeDialog
      icon={definition?.icon ?? "globe"}
      title={definition?.label ?? "Step"}
      description={description}
      isDirty={form.formState.isDirty || stepName?.isDirty || hasDraft}
      onClose={onClose}
    >
      {(requestClose) => (
        <Form {...form}>
          <form
            id={STEP_FORM_ID}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={form.handleSubmit((values) => {
              apply(values);
            })}
            onKeyDown={(event) => {
              if (
                (event.metaKey || event.ctrlKey) &&
                event.key.toLowerCase() === "s"
              ) {
                event.preventDefault();
                form.handleSubmit((values) => {
                  if (apply(values)) saveWithFeedback();
                })();
              }
            }}
          >
            <NodeDialogBody>{children}</NodeDialogBody>
            <NodeDialogFooter note="Applies to the canvas. Save the workflow to keep it.">
              <Button type="button" variant="outline" onClick={requestClose}>
                Cancel
              </Button>
              <Button type="submit">Apply</Button>
            </NodeDialogFooter>
          </form>
        </Form>
      )}
    </NodeDialog>
  );
};
