"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckIcon, Loader2Icon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { toast } from "sonner";
import { SecretInput } from "@/components/secret-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { getWebhookUrl } from "@/features/triggers/lib/webhook-url";
import { STORED_SECRET_FLAG } from "@/features/workflows/lib/stored-secret";
import { NodeType } from "@/generated/prisma/enums";
import { useTRPC } from "@/trpc/client";
import { getEventTypesProblem, parseEventTypes } from "./event-types";
import { stripeWebhookSecretSchema } from "./schema";

export const StripeTriggerDialog = ({ node, onClose }: StepDialogProps) => {
  const [isDirty, setIsDirty] = useState(false);

  return (
    <NodeDialog
      icon="/logos/stripe.svg"
      title="Stripe"
      description="Runs this workflow when Stripe sends an event."
      isDirty={isDirty}
      onClose={onClose}
    >
      {(requestClose) => (
        <SavedStepGate nodeId={node.id}>
          <StripeSetup
            nodeId={node.id}
            defaultEventTypes={
              Array.isArray(node.data.allowedEventTypes)
                ? node.data.allowedEventTypes
                : []
            }
            onDirtyChange={setIsDirty}
            onCancel={requestClose}
            onSaved={onClose}
          />
        </SavedStepGate>
      )}
    </NodeDialog>
  );
};

interface StripeSetupProps {
  nodeId: string;
  defaultEventTypes: string[];
  onDirtyChange: (isDirty: boolean) => void;
  onCancel: () => void;
  onSaved: () => void;
}

const StripeSetup = ({
  nodeId,
  defaultEventTypes,
  onDirtyChange,
  onCancel,
  onSaved,
}: StripeSetupProps) => {
  const id = useId();
  const trpc = useTRPC();
  const { workflowId, patchSavedNode } = useEditor();
  const [secret, setSecret] = useState("");
  const [eventTypes, setEventTypes] = useState(defaultEventTypes.join("\n"));
  const [errors, setErrors] = useState<{ secret?: string; events?: string }>(
    {},
  );

  const config = useQuery({
    ...trpc.workflows.getStripeWebhookConfig.queryOptions({
      workflowId,
      nodeId,
    }),
    staleTime: 0,
    retry: false,
  });
  const isConfigured = config.data?.configured ?? false;

  const saveConfig = useMutation(
    trpc.workflows.saveStripeWebhookConfig.mutationOptions({
      onSuccess: ({ allowedEventTypes }) => {
        patchSavedNode(nodeId, {
          allowedEventTypes,
          [STORED_SECRET_FLAG]: true,
        });
        toast.success("Stripe settings saved");
        onSaved();
      },
    }),
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = secret.trim();
    const next: typeof errors = {};
    if (trimmed) {
      const result = stripeWebhookSecretSchema.safeParse(trimmed);
      if (!result.success) next.secret = result.error.issues[0]?.message;
    } else if (!isConfigured) {
      next.secret = "Paste the signing secret from Stripe";
    }
    const eventsProblem = getEventTypesProblem(eventTypes);
    if (eventsProblem) next.events = eventsProblem;

    setErrors(next);
    if (next.secret || next.events) {
      focusFirstProblem(event.currentTarget);
      return;
    }
    saveConfig.mutate({
      workflowId,
      nodeId,
      webhookSecret: trimmed || undefined,
      allowedEventTypes: parseEventTypes(eventTypes),
    });
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col"
    >
      <NodeDialogBody>
        <CopyField
          label="Webhook URL"
          value={getWebhookUrl("/api/webhooks/stripe", workflowId, nodeId)}
        />

        <section className="space-y-3">
          <h3 className="text-sm font-medium">Connect Stripe</h3>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>
              In the Stripe Dashboard, open Developers, then Webhooks, and add
              an endpoint.
            </li>
            <li>Paste the webhook URL above and choose the events to send.</li>
            <li>
              Reveal the endpoint&apos;s signing secret and paste it below.
            </li>
          </ol>
        </section>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${id}-secret`}>Signing secret</Label>
            {isConfigured && (
              <span className="flex items-center gap-1 text-xs text-green-700">
                <CheckIcon aria-hidden className="size-3.5" />
                Saved
              </span>
            )}
          </div>
          <SecretInput
            id={`${id}-secret`}
            label="signing secret"
            autoComplete="off"
            value={secret}
            onChange={(event) => {
              setSecret(event.target.value);
              setErrors((current) => ({ ...current, secret: undefined }));
              onDirtyChange(true);
            }}
            aria-invalid={Boolean(errors.secret)}
            aria-describedby={`${id}-secret-help`}
            placeholder={
              isConfigured ? "Leave empty to keep the saved one" : "whsec_..."
            }
          />
          <p
            id={`${id}-secret-help`}
            className={
              errors.secret
                ? "text-sm text-destructive"
                : "text-sm text-muted-foreground"
            }
          >
            {errors.secret ??
              "It starts with whsec_ and is not your Stripe API key."}
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${id}-events`}>Only these events</Label>
          <Textarea
            id={`${id}-events`}
            value={eventTypes}
            onChange={(event) => {
              setEventTypes(event.target.value);
              setErrors((current) => ({ ...current, events: undefined }));
              onDirtyChange(true);
            }}
            aria-invalid={Boolean(errors.events)}
            aria-describedby={`${id}-events-help`}
            placeholder={"checkout.session.completed\ninvoice.paid"}
            spellCheck={false}
            className="min-h-24 font-mono text-sm"
          />
          <p
            id={`${id}-events-help`}
            className={
              errors.events
                ? "text-sm text-destructive"
                : "text-sm text-muted-foreground"
            }
          >
            {errors.events ??
              "Optional, one per line. Leave empty to run on every event Stripe sends."}
          </p>
        </div>

        <TriggerVariables type={NodeType.STRIPE_TRIGGER} />
      </NodeDialogBody>
      <NodeDialogFooter
        note="Saved right away, so Stripe can use it."
        error={(saveConfig.error ?? config.error)?.message}
      >
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={saveConfig.isPending || config.isLoading}
        >
          {saveConfig.isPending && (
            <Loader2Icon aria-hidden className="animate-spin" />
          )}
          Save settings
        </Button>
      </NodeDialogFooter>
    </form>
  );
};
