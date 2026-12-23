"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2Icon, RotateCwIcon } from "lucide-react";
import { useEffect, useState } from "react";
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
import {
  getWebhookUrl,
  WebhookUrlField,
} from "@/features/editor/components/webhook-url-field";
import { useEditor } from "@/features/editor/context";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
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
          <Button type="button" onClick={requestClose}>
            Done
          </Button>
        </NodeDialogFooter>
      </SavedStepGate>
    )}
  </NodeDialog>
);

const GoogleFormSetup = ({ nodeId }: { nodeId: string }) => {
  const { workflowId, patchSavedNode } = useEditor();
  const trpc = useTRPC();
  const [isRotating, setIsRotating] = useState(false);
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
    setIsRotating(false);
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
          <div className="space-y-2 rounded-md border border-destructive/40 p-3 text-sm">
            <p className="text-destructive">{error.message}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => mutate({ workflowId, nodeId, rotate: false })}
            >
              Try again
            </Button>
          </div>
        ) : (
          <Button type="button" disabled className="w-full">
            <Loader2Icon aria-hidden className="animate-spin" />
            Preparing your script...
          </Button>
        )}
      </section>

      <WebhookUrlField url={webhookUrl} />

      <section className="flex flex-col gap-3 rounded-md border p-3 text-sm sm:flex-row sm:items-center">
        <p className="flex-1 text-muted-foreground">
          {isRotating
            ? "The script in your form will stop working until you replace it with the new one."
            : "The script holds a private secret. If it leaks, make a new one."}
        </p>
        {isRotating ? (
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsRotating(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={rotate}
            >
              Replace secret
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending || !secret}
            onClick={() => setIsRotating(true)}
          >
            <RotateCwIcon aria-hidden />
            New secret
          </Button>
        )}
      </section>
    </>
  );
};
