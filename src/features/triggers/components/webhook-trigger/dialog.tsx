"use client";

import { Loader2Icon, SendIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/features/editor/components/copy-button";
import {
  NodeDialog,
  NodeDialogBody,
  NodeDialogFooter,
} from "@/features/editor/components/node-dialog";
import { SavedStepGate } from "@/features/editor/components/saved-step-gate";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { asRecord } from "@/features/executions/lib/record";
import { CopyField } from "@/features/triggers/components/copy-field";
import { LinkProblem } from "@/features/triggers/components/link-problem";
import { ListeningStatus } from "@/features/triggers/components/listening-status";
import { NextStepButton } from "@/features/triggers/components/next-step-button";
import { ReplaceSecret } from "@/features/triggers/components/replace-secret";
import {
  type ReceivedEvent,
  useTriggerLink,
} from "@/features/triggers/hooks/use-trigger-link";
import { EXAMPLE_WEBHOOK_BODY } from "@/features/triggers/lib/example-events";
import { getSampleFields } from "@/features/triggers/lib/sample";
import { getCurlExample, getWebhookLink } from "./link";

const LIVE_CHECK_DELAY = 2_500;

export const WebhookTriggerDialog = ({ node, onClose }: StepDialogProps) => (
  <NodeDialog
    icon="webhook"
    title="Webhook"
    description="Runs this workflow when another app calls your link."
    onClose={onClose}
  >
    {(requestClose) => (
      <SavedStepGate nodeId={node.id}>
        <NodeDialogBody>
          <WebhookSetup nodeId={node.id} />
        </NodeDialogBody>
        <NodeDialogFooter>
          <NextStepButton nodeId={node.id} onClose={requestClose} />
        </NodeDialogFooter>
      </SavedStepGate>
    )}
  </NodeDialog>
);

const WebhookSetup = ({ nodeId }: { nodeId: string }) => {
  const link = useTriggerLink(nodeId);
  const [isSending, setIsSending] = useState(false);
  const url = link.secret
    ? getWebhookLink(window.location.origin, nodeId, link.secret)
    : undefined;
  const curl = url ? getCurlExample(url) : "";

  const sendTest = async () => {
    if (!url) return;
    setIsSending(true);
    try {
      const response = await fetch(`${url}&m9m_test=1`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(EXAMPLE_WEBHOOK_BODY),
      });
      if (!response.ok) {
        const { error } = await response.json();
        throw new Error(error);
      }
      setTimeout(() => {
        link.checkLastEvent().catch(() => {});
      }, LIVE_CHECK_DELAY);
    } catch (error) {
      toast.error("The test request didn't get through", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      <section className="space-y-3">
        {link.error ? (
          <LinkProblem message={link.error.message} onRetry={link.load} />
        ) : (
          <CopyField label="Your link" value={url} />
        )}
        <p className="text-sm text-muted-foreground">
          Paste it into the app that should start this workflow, wherever it
          asks for a webhook URL. It works as soon as you copy it.
        </p>
      </section>

      <section className="space-y-3 rounded-md border p-4">
        <ListeningStatus isDone={link.received !== null}>
          {link.received
            ? `Received ${describeReceived(link.received)}`
            : "Waiting for a request..."}
        </ListeningStatus>
        {link.received ? (
          <ReceivedData received={link.received} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Send one from your app, or let us send an example. What arrives
            shows up here.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={link.received ? "outline" : "default"}
            disabled={!url || isSending}
            onClick={sendTest}
          >
            {isSending ? (
              <Loader2Icon aria-hidden className="animate-spin" />
            ) : (
              <SendIcon aria-hidden />
            )}
            Send a test request
          </Button>
        </div>
        <details className="text-sm">
          <summary className="pointer-coarse:py-2 w-fit cursor-pointer rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            Send one from a terminal
          </summary>
          <div className="mt-2 space-y-2">
            <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs leading-relaxed">
              {curl}
            </pre>
            <div className="flex flex-wrap items-center gap-3">
              <CopyButton
                text={curl}
                label="Copy command"
                size="sm"
                disabled={!url}
              />
              <p className="flex-1 basis-48 text-xs text-muted-foreground">
                Remove <code>&amp;m9m_test=1</code> to run the workflow too.
              </p>
            </div>
          </div>
        </details>
      </section>

      <ReplaceSecret
        explanation="Anyone with this link can start the workflow. If it leaks, make a new one."
        warning="The old link stops working right away. You will need to paste the new one everywhere you use it."
        actionLabel="New link"
        confirmLabel="Replace link"
        disabled={link.isPending || !link.secret}
        onConfirm={() =>
          link.rotate({
            onSuccess: () =>
              toast.success("New link ready. Copy it into your app"),
            onError: (message) => toast.error(message),
          })
        }
      />

      <details className="text-sm">
        <summary className="pointer-coarse:py-2 w-fit cursor-pointer rounded-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          Good to know
        </summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted-foreground">
          <li>
            Send JSON, a form or plain text with POST, PUT or PATCH. GET works
            too, with values after the ? in the link.
          </li>
          <li>
            You can use it in a form on your website. Visitors can see the link
            in the page, so only do this for forms anyone may submit.
          </li>
          <li>Up to 256 KB per request and 120 requests per minute.</li>
          <li>
            If your app may send the same thing twice, add an{" "}
            <code>Idempotency-Key</code> header. Repeats with the same key run
            once.
          </li>
        </ul>
      </details>
    </>
  );
};

const describeReceived = ({ receivedAt, sample }: ReceivedEvent) => {
  const date = new Date(receivedAt);
  const isToday = date.toDateString() === new Date().toDateString();
  const time = date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
  const method = asRecord(sample?.data.webhook).method;
  return [
    typeof method === "string" ? `a ${method} request` : "a request",
    isToday ? `at ${time}` : `on ${date.toLocaleDateString()}`,
  ].join(" ");
};

const ReceivedData = ({ received }: { received: ReceivedEvent }) => {
  const webhook = asRecord(received.sample?.data.webhook);
  const fields = ["body", "query"].flatMap((part) =>
    getSampleFields(`webhook.${part}`, webhook[part] || undefined),
  );

  return (
    <div className="space-y-2">
      {fields.length > 0 ? (
        <dl className="max-h-56 divide-y overflow-y-auto rounded-md border text-xs">
          {fields.map(({ token, example }) => (
            <div
              key={token}
              className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:justify-between sm:gap-4"
            >
              <dt className="shrink-0 sm:max-w-1/2">
                <code className="break-all">{token}</code>
              </dt>
              <dd className="min-w-0 truncate text-muted-foreground">
                {example}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">
          The request had no data in it.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {received.isTest === true &&
          "This was a test, so the workflow didn't run. "}
        {received.isTest === false && "The workflow ran with this. "}
        {fields.length > 0 &&
          "Use these values in the next steps with Insert data."}
      </p>
    </div>
  );
};
