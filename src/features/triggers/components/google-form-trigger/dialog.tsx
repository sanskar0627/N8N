"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/features/editor/components/copy-button";
import {
  NodeDialog,
  NodeDialogBody,
  NodeDialogFooter,
} from "@/features/editor/components/node-dialog";
import { SavedStepGate } from "@/features/editor/components/saved-step-gate";
import { TriggerVariables } from "@/features/editor/components/trigger-variables";
import { useEditor } from "@/features/editor/context";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { LinkProblem } from "@/features/triggers/components/link-problem";
import { NextStepButton } from "@/features/triggers/components/next-step-button";
import { ReplaceSecret } from "@/features/triggers/components/replace-secret";
import { getWebhookUrl } from "@/features/triggers/lib/webhook-url";
import { STORED_SECRET_FLAG } from "@/features/workflows/lib/stored-secret";
import { NodeType } from "@/generated/prisma/enums";
import { useTRPC } from "@/trpc/client";
import { generateGoogleFormScript } from "./script";

export const GoogleFormTriggerDialog = ({ node, onClose }: StepDialogProps) => (
  <NodeDialog
    icon="/logos/googleform.svg"
    title="Google Form"
    description="Runs this workflow each time someone submits your form."
    onClose={onClose}
  >
    {(requestClose) => (
      <SavedStepGate nodeId={node.id}>
        <NodeDialogBody>
          <GoogleFormSetup nodeId={node.id} />
          <TriggerVariables type={NodeType.GOOGLE_FORM_TRIGGER} />
        </NodeDialogBody>
        <NodeDialogFooter>
          <NextStepButton nodeId={node.id} onClose={requestClose} />
        </NodeDialogFooter>
      </SavedStepGate>
    )}
  </NodeDialog>
);

const GoogleFormSetup = ({ nodeId }: { nodeId: string }) => {
  const { workflowId, patchSavedNode } = useEditor();
  const trpc = useTRPC();
  const { mutate, data, error, isPending } = useMutation(
    trpc.workflows.generateGoogleFormSecret.mutationOptions({
      onSuccess: () => patchSavedNode(nodeId, { [STORED_SECRET_FLAG]: true }),
    }),
  );

  useEffect(() => {
    mutate({ workflowId, nodeId, rotate: false });
  }, [mutate, nodeId, workflowId]);

  const webhookUrl = getWebhookUrl(
    "/api/webhooks/google-form",
    workflowId,
    nodeId,
  );
  const secret = data?.secret;

  const rotate = () => {
    mutate(
      { workflowId, nodeId, rotate: true },
      {
        onSuccess: () =>
          toast.success("New secret ready. Copy the script into your form"),
        onError: (rotateError) => toast.error(rotateError.message),
      },
    );
  };

  return (
    <>
      <section className="space-y-3">
        <h3 className="text-sm font-medium">Connect your form</h3>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            In your Google Form, open the three-dot menu and choose Apps Script.
          </li>
          <li>Replace what is in the editor with this script, then save it.</li>
          <li>
            Open Triggers (the clock icon), add a trigger for{" "}
            <code className="text-foreground">onFormSubmit</code>, and set the
            event type to &quot;On form submit&quot;.
          </li>
          <li>Allow access when Google asks.</li>
        </ol>
        {secret ? (
          <CopyButton
            variant="default"
            text={generateGoogleFormScript(webhookUrl, secret)}
            label="Copy script"
            className="w-full"
          />
        ) : error && !isPending ? (
          <LinkProblem
            message={error.message}
            onRetry={() => mutate({ workflowId, nodeId, rotate: false })}
          />
        ) : (
          <Button type="button" disabled className="w-full">
            <Loader2Icon aria-hidden className="animate-spin" />
            Preparing your script...
          </Button>
        )}
      </section>

      <ReplaceSecret
        explanation="The script holds a private secret. If it leaks, make a new one."
        warning="The script in your form will stop working until you replace it with the new one."
        actionLabel="New secret"
        confirmLabel="Replace secret"
        disabled={isPending || !secret}
        onConfirm={rotate}
      />
    </>
  );
};
