"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  NodeDialog,
  NodeDialogBody,
  NodeDialogFooter,
} from "@/features/editor/components/node-dialog";
import { SavedStepGate } from "@/features/editor/components/saved-step-gate";
import { TriggerVariables } from "@/features/editor/components/trigger-variables";
import { useEditor } from "@/features/editor/context";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { useTriggerLink } from "@/features/triggers/hooks/use-trigger-link";
import type { EventChoice } from "@/features/triggers/lib/event-choices";
import type { NodeType } from "@/generated/prisma/enums";
import { useTRPC } from "@/trpc/client";
import { ConnectionSetup, type ConnectionValues } from "./connection-setup";
import { EventPicker } from "./event-picker";
import { NextStepButton } from "./next-step-button";

type RepositoryService = {
  type: NodeType;
  name: string;
  icon: string;
  path: string;
  choices: readonly EventChoice[];
  readEvents: (value: unknown) => string[];
  onlyNewText: string;
  steps: (values: ConnectionValues) => ReactNode;
};

const RepositoryConnection = ({
  nodeId,
  service,
}: {
  nodeId: string;
  service: RepositoryService;
}) => (
  <ConnectionSetup
    nodeId={nodeId}
    link={useTriggerLink(nodeId)}
    service={service.name}
    path={service.path}
    steps={service.steps}
  />
);

export const RepositoryTriggerDialog = ({
  node,
  onClose,
  service,
}: Pick<StepDialogProps, "node" | "onClose"> & {
  service: RepositoryService;
}) => {
  const trpc = useTRPC();
  const { workflowId, patchSavedNode } = useEditor();
  const [saved] = useState(() => service.readEvents(node.data.events));
  const [events, setEvents] = useState(saved);
  const [savedOnlyNew] = useState(() => node.data.onlyNew !== false);
  const [onlyNew, setOnlyNew] = useState(savedOnlyNew);
  const onlyNewId = useId();
  const isDirty = events.join() !== saved.join() || onlyNew !== savedOnlyNew;

  const saveEvents = useMutation(
    trpc.triggers.saveRepositoryEvents.mutationOptions({
      onSuccess: (result) => {
        patchSavedNode(node.id, result);
        toast.success(`${service.name} settings saved`);
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <NodeDialog
      icon={service.icon}
      title={service.name}
      description="Runs this workflow when something happens in your repo."
      isDirty={isDirty}
      onClose={onClose}
    >
      {(requestClose) => (
        <SavedStepGate nodeId={node.id}>
          <NodeDialogBody>
            <fieldset className="space-y-3">
              <legend className="mb-3 text-sm font-medium">Run on</legend>
              <EventPicker
                choices={service.choices}
                value={events}
                onChange={setEvents}
              />
              <div className="flex items-center justify-between gap-4 pt-1">
                <div>
                  <Label htmlFor={onlyNewId}>Only new ones</Label>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {onlyNew
                      ? service.onlyNewText
                      : "Every change runs the workflow, including edits, merges and closes."}
                  </p>
                </div>
                <Switch
                  id={onlyNewId}
                  checked={onlyNew}
                  onCheckedChange={setOnlyNew}
                />
              </div>
            </fieldset>
            <RepositoryConnection nodeId={node.id} service={service} />
            <TriggerVariables type={service.type} />
          </NodeDialogBody>
          <NodeDialogFooter
            note={isDirty ? "Used right away once saved." : undefined}
          >
            {isDirty ? (
              <>
                <Button type="button" variant="outline" onClick={requestClose}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={events.length === 0 || saveEvents.isPending}
                  onClick={() =>
                    saveEvents.mutate({
                      workflowId,
                      nodeId: node.id,
                      events,
                      onlyNew,
                    })
                  }
                >
                  {saveEvents.isPending && (
                    <Loader2Icon aria-hidden className="animate-spin" />
                  )}
                  Save settings
                </Button>
              </>
            ) : (
              <NextStepButton nodeId={node.id} onClose={onClose} />
            )}
          </NodeDialogFooter>
        </SavedStepGate>
      )}
    </NodeDialog>
  );
};
