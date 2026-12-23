"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { CopyField } from "@/features/triggers/components/copy-field";
import { LinkProblem } from "@/features/triggers/components/link-problem";
import { ListeningStatus } from "@/features/triggers/components/listening-status";
import { NextStepButton } from "@/features/triggers/components/next-step-button";
import { ReplaceSecret } from "@/features/triggers/components/replace-secret";
import { useTriggerLink } from "@/features/triggers/hooks/use-trigger-link";
import { getWebhookUrl } from "@/features/triggers/lib/webhook-url";
import { NodeType } from "@/generated/prisma/enums";
import { useTRPC } from "@/trpc/client";
import { GITHUB_EVENT_CHOICES, readGithubEvents, readOnlyNew } from "./events";

const isLocalAddress = () =>
  /^(localhost|127\.|\[::1\]|.*\.local$)/.test(window.location.hostname);

export const GithubTriggerDialog = ({ node, onClose }: StepDialogProps) => {
  const trpc = useTRPC();
  const { workflowId, patchSavedNode } = useEditor();
  const [saved] = useState(() => readGithubEvents(node.data.events));
  const [events, setEvents] = useState(saved);
  const [savedOnlyNew] = useState(() => readOnlyNew(node.data.onlyNew));
  const [onlyNew, setOnlyNew] = useState(savedOnlyNew);
  const onlyNewId = useId();
  const isDirty = events.join() !== saved.join() || onlyNew !== savedOnlyNew;

  const saveEvents = useMutation(
    trpc.triggers.saveGithubEvents.mutationOptions({
      onSuccess: (result) => {
        patchSavedNode(node.id, result);
        toast.success("GitHub settings saved");
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <NodeDialog
      icon="github"
      title="GitHub"
      description="Runs this workflow when something happens in your repo."
      isDirty={isDirty}
      onClose={onClose}
    >
      {(requestClose) => (
        <SavedStepGate nodeId={node.id}>
          <NodeDialogBody>
            <fieldset className="space-y-3">
              <legend className="mb-3 text-sm font-medium">Run on</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {GITHUB_EVENT_CHOICES.map((choice) => (
                  <EventChoice
                    key={choice.id}
                    label={choice.label}
                    description={choice.description}
                    isChecked={events.includes(choice.id)}
                    onChange={(isChecked) =>
                      setEvents((current) =>
                        GITHUB_EVENT_CHOICES.map(({ id }) => id).filter((id) =>
                          id === choice.id ? isChecked : current.includes(id),
                        ),
                      )
                    }
                  />
                ))}
              </div>
              {events.length === 0 && (
                <p role="alert" className="text-sm text-destructive">
                  Choose at least one event
                </p>
              )}
              <div className="flex items-center justify-between gap-4 pt-1">
                <div>
                  <Label htmlFor={onlyNewId}>Only new ones</Label>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {onlyNew
                      ? "Skips edits, labels, merges and closes."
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
            <GithubSetup nodeId={node.id} />
            <TriggerVariables type={NodeType.GITHUB_TRIGGER} />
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

const EventChoice = ({
  label,
  description,
  isChecked,
  onChange,
}: {
  label: string;
  description: string;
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
        <span className="block text-xs text-muted-foreground">
          {description}
        </span>
      </span>
    </label>
  );
};

const GithubSetup = ({ nodeId }: { nodeId: string }) => {
  const { workflowId } = useEditor();
  const link = useTriggerLink(nodeId);
  const isConnected = link.connectedAt !== null;

  return (
    <>
      <section className="space-y-4 rounded-md border p-4">
        <ListeningStatus isDone={isConnected}>
          {isConnected ? "Connected to GitHub" : "Waiting for GitHub..."}
        </ListeningStatus>
        {link.received && (
          <p className="text-sm text-muted-foreground">
            Last event received{" "}
            {new Date(link.received.receivedAt).toLocaleString()}
          </p>
        )}
        {link.error ? (
          <LinkProblem message={link.error.message} onRetry={link.load} />
        ) : (
          <SetupSteps isConnected={isConnected}>
            <ol className="list-decimal space-y-4 pl-5 text-sm text-muted-foreground marker:text-foreground">
              <li>
                On GitHub, open your repo and go to <Term>Settings</Term>,{" "}
                <Term>Webhooks</Term>, then <Term>Add webhook</Term>.
              </li>
              <li>
                <div className="space-y-3 text-foreground">
                  <CopyField
                    label="Copy this into Payload URL"
                    value={
                      link.secret
                        ? getWebhookUrl(
                            "/api/webhooks/github",
                            workflowId,
                            nodeId,
                          )
                        : undefined
                    }
                  />
                  <CopyField
                    label="Copy this into Secret"
                    value={link.secret}
                    isSecret
                  />
                </div>
              </li>
              <li>
                Set Content type to <Term>application/json</Term>.
              </li>
              <li>
                Choose <Term>Send me everything</Term>. Only the events you
                ticked above run this workflow.
              </li>
              <li>
                Click <Term>Add webhook</Term>. This page shows Connected a
                moment later.
              </li>
            </ol>
          </SetupSteps>
        )}
        {!isConnected && isLocalAddress() && (
          <p className="text-sm text-amber-700">
            GitHub can&apos;t reach {window.location.host}, because it only
            exists on your computer. Use the public address of your app.
          </p>
        )}
      </section>

      <ReplaceSecret
        explanation="The secret proves that events really come from GitHub. If it leaks, make a new one."
        warning="Events stop arriving until you paste the new secret into the webhook on GitHub."
        actionLabel="New secret"
        confirmLabel="Replace secret"
        disabled={link.isPending || !link.secret}
        onConfirm={() =>
          link.rotate({
            onSuccess: () =>
              toast.success("New secret ready. Copy it into GitHub"),
            onError: (message) => toast.error(message),
          })
        }
      />
    </>
  );
};

const SetupSteps = ({
  isConnected,
  children,
}: {
  isConnected: boolean;
  children: ReactNode;
}) =>
  isConnected ? (
    <details className="text-sm">
      <summary className="pointer-coarse:py-2 w-fit cursor-pointer rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        Show the setup steps
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  ) : (
    children
  );

const Term = ({ children }: { children: string }) => (
  <span className="font-medium text-foreground">{children}</span>
);
