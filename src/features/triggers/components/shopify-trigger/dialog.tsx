"use client";

import { useMutation } from "@tanstack/react-query";
import { CheckIcon, Loader2Icon } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { SecretInput } from "@/components/secret-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  NodeDialog,
  NodeDialogBody,
  NodeDialogFooter,
} from "@/features/editor/components/node-dialog";
import { SavedStepGate } from "@/features/editor/components/saved-step-gate";
import { TriggerVariables } from "@/features/editor/components/trigger-variables";
import { useEditor } from "@/features/editor/context";
import { focusFirstProblem } from "@/features/editor/lib/focus-problem";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { CopyField } from "@/features/triggers/components/copy-field";
import { EventPicker } from "@/features/triggers/components/event-picker";
import { ListeningStatus } from "@/features/triggers/components/listening-status";
import { LocalAddressNote } from "@/features/triggers/components/local-address-note";
import { NextStepButton } from "@/features/triggers/components/next-step-button";
import { SetupSteps, Term } from "@/features/triggers/components/setup-steps";
import { useTriggerEvents } from "@/features/triggers/hooks/use-trigger-events";
import { getWebhookUrl } from "@/features/triggers/lib/webhook-url";
import {
  hasStoredSecret,
  STORED_SECRET_FLAG,
} from "@/features/workflows/lib/stored-secret";
import { NodeType } from "@/generated/prisma/enums";
import { useTRPC } from "@/trpc/client";
import {
  getShopifySecretProblem,
  readShopifyTopics,
  SHOPIFY_TOPICS,
} from "./topics";

export const ShopifyTriggerDialog = ({ node, onClose }: StepDialogProps) => {
  const [saved, setSaved] = useState<string[]>(() =>
    readShopifyTopics(node.data.events),
  );
  const [events, setEvents] = useState(saved);
  const [secret, setSecret] = useState("");
  const isDirty = events.join() !== saved.join() || secret !== "";

  return (
    <NodeDialog
      icon="/logos/shopify.svg"
      title="Shopify"
      description="Runs this workflow when something happens in your shop."
      isDirty={isDirty}
      onClose={onClose}
    >
      {(requestClose) => (
        <SavedStepGate nodeId={node.id}>
          <ShopifySetup
            nodeId={node.id}
            isInitiallyConfigured={hasStoredSecret(node.data)}
            events={events}
            onEventsChange={setEvents}
            secret={secret}
            onSecretChange={setSecret}
            isDirty={isDirty}
            onSaved={() => {
              setSaved(events);
              setSecret("");
            }}
            onCancel={requestClose}
            onClose={onClose}
          />
        </SavedStepGate>
      )}
    </NodeDialog>
  );
};

interface ShopifySetupProps {
  nodeId: string;
  isInitiallyConfigured: boolean;
  events: string[];
  onEventsChange: (events: string[]) => void;
  secret: string;
  onSecretChange: (secret: string) => void;
  isDirty: boolean;
  onSaved: () => void;
  onCancel: () => void;
  onClose: () => void;
}

const ShopifySetup = ({
  nodeId,
  isInitiallyConfigured,
  events,
  onEventsChange,
  secret,
  onSecretChange,
  isDirty,
  onSaved,
  onCancel,
  onClose,
}: ShopifySetupProps) => {
  const id = useId();
  const trpc = useTRPC();
  const { workflowId, patchSavedNode } = useEditor();
  const { received, connectedAt, setConnectedAt, checkLastEvent } =
    useTriggerEvents(nodeId);
  const [isConfigured, setIsConfigured] = useState(isInitiallyConfigured);
  const [problem, setProblem] = useState<string | null>(null);
  const isConnected = connectedAt !== null;

  useEffect(() => {
    checkLastEvent().catch(() => {});
  }, [checkLastEvent]);

  const save = useMutation(
    trpc.triggers.saveShopify.mutationOptions({
      onSuccess: (result) => {
        patchSavedNode(nodeId, {
          events: result.events,
          connectedAt: result.connectedAt,
          [STORED_SECRET_FLAG]: result.hasSecret,
        });
        setConnectedAt(result.connectedAt ?? null);
        setIsConfigured(result.hasSecret);
        onSaved();
        toast.success("Shopify settings saved");
        if (result.connectedAt) onClose();
      },
    }),
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next =
      secret.trim() || !isConfigured ? getShopifySecretProblem(secret) : null;
    setProblem(next);
    if (next) focusFirstProblem(event.currentTarget);
    if (next || events.length === 0) return;
    save.mutate({
      workflowId,
      nodeId,
      secret: secret.trim() || undefined,
      events,
    });
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col"
    >
      <NodeDialogBody>
        <fieldset className="space-y-3">
          <legend className="mb-3 text-sm font-medium">Run on</legend>
          <EventPicker
            choices={SHOPIFY_TOPICS}
            value={events}
            onChange={onEventsChange}
          />
        </fieldset>

        <section className="space-y-4 rounded-md border p-4">
          <ListeningStatus isDone={isConnected}>
            {isConnected
              ? "Connected to Shopify"
              : isConfigured
                ? "Waiting for Shopify..."
                : "Connect your shop"}
          </ListeningStatus>
          {received && (
            <p className="text-sm text-muted-foreground">
              Last event received{" "}
              {new Date(received.receivedAt).toLocaleString()}
            </p>
          )}
          <SetupSteps isConnected={isConnected}>
            <li>
              In Shopify, go to <Term>Settings</Term>,{" "}
              <Term>Notifications</Term>, <Term>Webhooks</Term>, then{" "}
              <Term>Create webhook</Term>.
            </li>
            <li>
              Choose one of the events you ticked above, and <Term>JSON</Term>{" "}
              as the format.
            </li>
            <li>
              <div className="text-foreground">
                <CopyField
                  label="Copy this into URL, then save"
                  value={getWebhookUrl(
                    "/api/webhooks/shopify",
                    workflowId,
                    nodeId,
                  )}
                />
              </div>
              {events.length > 1 && (
                <p className="mt-2">
                  Do the same for each of the {events.length} events, with the
                  same URL.
                </p>
              )}
            </li>
            <li>
              On the same page, Shopify shows the code your webhooks are signed
              with. Copy it, paste it below and save.
            </li>
          </SetupSteps>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`${id}-secret`}>Signing code</Label>
              {isConfigured && (
                <span className="flex items-center gap-1 text-xs text-green-700">
                  <CheckIcon aria-hidden className="size-3.5" />
                  Saved
                </span>
              )}
            </div>
            <SecretInput
              id={`${id}-secret`}
              label="signing code"
              autoComplete="off"
              value={secret}
              onChange={(event) => {
                onSecretChange(event.target.value);
                setProblem(null);
              }}
              aria-invalid={Boolean(problem)}
              aria-describedby={`${id}-secret-help`}
              placeholder={
                isConfigured
                  ? "Leave empty to keep the saved one"
                  : "Paste the code from Shopify"
              }
            />
            <p
              id={`${id}-secret-help`}
              className={
                problem
                  ? "text-sm text-destructive"
                  : "text-sm text-muted-foreground"
              }
            >
              {problem ??
                "It proves that events really come from your shop. All webhooks of a shop share one code."}
            </p>
          </div>
          {isConfigured && !isConnected && (
            <p className="text-sm text-muted-foreground">
              To try it, send a test notification for the webhook in Shopify, or
              wait for the next real event.
            </p>
          )}
          {!isConnected && <LocalAddressNote service="Shopify" />}
        </section>

        <TriggerVariables type={NodeType.SHOPIFY_TRIGGER} />
      </NodeDialogBody>
      <NodeDialogFooter
        error={save.error?.message}
        note={isDirty ? "Used right away once saved." : undefined}
      >
        {isDirty || !isConfigured ? (
          <>
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={events.length === 0 || save.isPending}
            >
              {save.isPending && (
                <Loader2Icon aria-hidden className="animate-spin" />
              )}
              Save settings
            </Button>
          </>
        ) : (
          <NextStepButton nodeId={nodeId} onClose={onClose} />
        )}
      </NodeDialogFooter>
    </form>
  );
};
