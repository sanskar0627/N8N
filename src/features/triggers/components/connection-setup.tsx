"use client";

import type { ReactNode } from "react";
import { toast } from "sonner";
import { useEditor } from "@/features/editor/context";
import type { TriggerLink } from "@/features/triggers/hooks/use-trigger-link";
import { getWebhookUrl } from "@/features/triggers/lib/webhook-url";
import { LinkProblem } from "./link-problem";
import { ListeningStatus } from "./listening-status";
import { LocalAddressNote } from "./local-address-note";
import { ReplaceSecret } from "./replace-secret";
import { SetupSteps } from "./setup-steps";

export type ConnectionValues = {
  url: string | undefined;
  secret: string | undefined;
};

interface ConnectionSetupProps {
  nodeId: string;
  link: TriggerLink;
  service: string;
  path: string;
  steps: (values: ConnectionValues) => ReactNode;
  children?: ReactNode;
}

export const ConnectionSetup = ({
  nodeId,
  link,
  service,
  path,
  steps,
  children,
}: ConnectionSetupProps) => {
  const { workflowId } = useEditor();
  const isConnected = link.connectedAt !== null;

  return (
    <>
      <section className="space-y-4 rounded-md border p-4">
        <ListeningStatus isDone={isConnected}>
          {isConnected
            ? `Connected to ${service}`
            : `Waiting for ${service}...`}
        </ListeningStatus>
        {link.received && (
          <p className="text-sm text-muted-foreground">
            Last event received{" "}
            {new Date(link.received.receivedAt).toLocaleString()}
          </p>
        )}
        {children}
        {link.error ? (
          <LinkProblem message={link.error.message} onRetry={link.load} />
        ) : (
          <SetupSteps isConnected={isConnected}>
            {steps({
              url: link.secret
                ? getWebhookUrl(path, workflowId, nodeId)
                : undefined,
              secret: link.secret,
            })}
          </SetupSteps>
        )}
        {!isConnected && <LocalAddressNote service={service} />}
      </section>

      <ReplaceSecret
        explanation={`The secret proves that events really come from ${service}. If it leaks, make a new one.`}
        warning={`Events stop arriving until you paste the new secret into the webhook on ${service}.`}
        actionLabel="New secret"
        confirmLabel="Replace secret"
        disabled={link.isPending || !link.secret}
        onConfirm={() =>
          link.rotate({
            onSuccess: () =>
              toast.success(`New secret ready. Copy it into ${service}`),
            onError: (message) => toast.error(message),
          })
        }
      />
    </>
  );
};
