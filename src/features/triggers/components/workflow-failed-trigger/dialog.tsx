"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { ChoiceBox } from "@/features/triggers/components/event-picker";
import { LinkProblem } from "@/features/triggers/components/link-problem";
import { NextStepButton } from "@/features/triggers/components/next-step-button";
import { NodeType } from "@/generated/prisma/enums";
import { useTRPC } from "@/trpc/client";
import { MAX_WATCHED_WORKFLOWS, readWatchedWorkflows } from "./config";

const SEARCH_FROM = 9;

export const WorkflowFailedTriggerDialog = ({
  node,
  onClose,
}: StepDialogProps) => {
  const id = useId();
  const trpc = useTRPC();
  const { workflowId, patchSavedNode } = useEditor();
  const [saved] = useState(() => readWatchedWorkflows(node.data.workflowIds));
  const [chosen, setChosen] = useState(saved);
  const [watchesAll, setWatchesAll] = useState(saved.length === 0);
  const workflowIds = watchesAll ? [] : chosen;
  const isDirty =
    [...workflowIds].sort().join() !== [...saved].sort().join() ||
    watchesAll !== (saved.length === 0);

  const save = useMutation(
    trpc.triggers.saveWatchedWorkflows.mutationOptions({
      onSuccess: (result) => {
        patchSavedNode(node.id, result);
        toast.success("Settings saved");
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <NodeDialog
      icon="failed"
      title="Workflow failed"
      description="Runs this workflow when another one of yours fails."
      isDirty={isDirty}
      onClose={onClose}
    >
      {(requestClose) => (
        <SavedStepGate nodeId={node.id}>
          <NodeDialogBody>
            <div className="flex items-center justify-between gap-4 rounded-md border p-4">
              <div>
                <Label htmlFor={`${id}-all`}>Watch all my workflows</Label>
                <p className="mt-1 text-sm text-muted-foreground">
                  {watchesAll
                    ? "New ones are watched too."
                    : "Only the ones you choose below."}
                </p>
              </div>
              <Switch
                id={`${id}-all`}
                checked={watchesAll}
                onCheckedChange={setWatchesAll}
              />
            </div>
            {!watchesAll && (
              <WorkflowChoices
                workflowId={workflowId}
                chosen={chosen}
                onChange={setChosen}
              />
            )}
            <p className="text-sm text-muted-foreground">
              It works as soon as this step is saved. A failure of this workflow
              itself never starts it again, so it can&apos;t go in circles.
            </p>
            <TriggerVariables type={NodeType.WORKFLOW_FAILED_TRIGGER} />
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
                  disabled={
                    (!watchesAll && chosen.length === 0) || save.isPending
                  }
                  onClick={() =>
                    save.mutate({ workflowId, nodeId: node.id, workflowIds })
                  }
                >
                  {save.isPending && (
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

const WorkflowChoices = ({
  workflowId,
  chosen,
  onChange,
}: {
  workflowId: string;
  chosen: string[];
  onChange: (chosen: string[]) => void;
}) => {
  const trpc = useTRPC();
  const [search, setSearch] = useState("");
  const { data, error, refetch } = useQuery(
    trpc.triggers.getOtherWorkflows.queryOptions({ workflowId }),
  );
  if (error) {
    return <LinkProblem message={error.message} onRetry={() => refetch()} />;
  }
  if (!data) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon aria-hidden className="size-4 animate-spin" />
        Loading your workflows...
      </p>
    );
  }
  if (data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        You have no other workflows yet.
      </p>
    );
  }

  const wanted = search.trim().toLowerCase();
  const shown = data.filter(({ name }) => name.toLowerCase().includes(wanted));
  const existing = chosen.filter((id) => data.some((entry) => entry.id === id));
  const toggle = (id: string, isChecked: boolean) =>
    onChange(
      isChecked ? [...existing, id] : existing.filter((other) => other !== id),
    );

  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 text-sm font-medium">Workflows to watch</legend>
      {data.length >= SEARCH_FROM && (
        <Input
          type="search"
          aria-label="Search workflows"
          placeholder="Search workflows"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <div className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
        {shown.map(({ id, name }) => (
          <ChoiceBox
            key={id}
            label={name}
            isChecked={chosen.includes(id)}
            onChange={(isChecked) => toggle(id, isChecked)}
          />
        ))}
      </div>
      {shown.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No workflow has that name.
        </p>
      )}
      {existing.length === 0 && (
        <p role="alert" className="text-sm text-destructive">
          {chosen.length > 0 && "The workflow chosen here was deleted. "}
          Choose at least one workflow
        </p>
      )}
      {chosen.length > MAX_WATCHED_WORKFLOWS && (
        <p role="alert" className="text-sm text-destructive">
          Choose up to {MAX_WATCHED_WORKFLOWS}, or watch all of them.
        </p>
      )}
    </fieldset>
  );
};
