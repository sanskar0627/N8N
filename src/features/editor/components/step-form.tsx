"use client";

import type { ReactNode } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useEditor } from "@/features/editor/context";
import { getNodeDefinition } from "@/features/editor/lib/node-catalog";
import { NodeDialog, NodeDialogBody, NodeDialogFooter } from "./node-dialog";

interface StepFormProps<T extends FieldValues> {
  form: UseFormReturn<T>;
  nodeId: string;
  nodeType: string | undefined;
  description: string;
  toNodeData: (values: T) => Record<string, unknown>;
  onClose: () => void;
  children: ReactNode;
}

export const StepForm = <T extends FieldValues>({
  form,
  nodeId,
  nodeType,
  description,
  toNodeData,
  onClose,
  children,
}: StepFormProps<T>) => {
  const { updateNodeData, saveWithFeedback } = useEditor();
  const definition = getNodeDefinition(nodeType);

  const apply = (values: T) => {
    updateNodeData(nodeId, toNodeData(values));
    onClose();
  };

  return (
    <NodeDialog
      icon={definition?.icon ?? "globe"}
      title={definition?.label ?? "Step"}
      description={description}
      isDirty={form.formState.isDirty}
      onClose={onClose}
    >
      {(requestClose) => (
        <Form {...form}>
          <form
            noValidate
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={form.handleSubmit(apply)}
            onKeyDown={(event) => {
              if (
                (event.metaKey || event.ctrlKey) &&
                event.key.toLowerCase() === "s"
              ) {
                event.preventDefault();
                form.handleSubmit((values) => {
                  apply(values);
                  saveWithFeedback();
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
