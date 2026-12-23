"use client";

import {
  NodeDialog,
  NodeDialogBody,
  NodeDialogFooter,
} from "@/features/editor/components/node-dialog";
import { SavedStepGate } from "@/features/editor/components/saved-step-gate";
import { TriggerVariables } from "@/features/editor/components/trigger-variables";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { asRecord } from "@/features/executions/lib/record";
import {
  ConnectionSetup,
  type ConnectionValues,
} from "@/features/triggers/components/connection-setup";
import { CopyField } from "@/features/triggers/components/copy-field";
import { NextStepButton } from "@/features/triggers/components/next-step-button";
import { SampleFields } from "@/features/triggers/components/sample-fields";
import { Term } from "@/features/triggers/components/setup-steps";
import { useTriggerLink } from "@/features/triggers/hooks/use-trigger-link";
import { getSampleFields } from "@/features/triggers/lib/sample";
import { NodeType } from "@/generated/prisma/enums";

export const TypeformTriggerDialog = ({ node, onClose }: StepDialogProps) => (
  <NodeDialog
    icon="/logos/typeform.svg"
    title="Typeform"
    description="Runs this workflow each time someone finishes your form."
    onClose={onClose}
  >
    {(requestClose) => (
      <SavedStepGate nodeId={node.id}>
        <NodeDialogBody>
          <TypeformSetup nodeId={node.id} />
          <TriggerVariables type={NodeType.TYPEFORM_TRIGGER} />
        </NodeDialogBody>
        <NodeDialogFooter>
          <NextStepButton nodeId={node.id} onClose={requestClose} />
        </NodeDialogFooter>
      </SavedStepGate>
    )}
  </NodeDialog>
);

const TypeformSteps = ({ url, secret }: ConnectionValues) => (
  <>
    <li>
      In Typeform, open your form and go to <Term>Connect</Term>,{" "}
      <Term>Webhooks</Term>, then <Term>Add a webhook</Term>.
    </li>
    <li>
      <div className="space-y-3 text-foreground">
        <CopyField label="Copy this into Destination URL" value={url} />
      </div>
      <p className="mt-2">
        Click <Term>Save webhook</Term>.
      </p>
    </li>
    <li>
      Click <Term>Edit</Term> next to the new webhook.
      <div className="my-3 text-foreground">
        <CopyField label="Copy this into Secret" value={secret} isSecret />
      </div>
      Click <Term>Save changes</Term>.
    </li>
    <li>Turn the webhook on with the switch next to it.</li>
    <li>
      Click <Term>View deliveries</Term>, then <Term>Send test request</Term>.
      This page then shows Connected.
    </li>
  </>
);

const TypeformSetup = ({ nodeId }: { nodeId: string }) => {
  const link = useTriggerLink(nodeId);
  const answers = asRecord(link.received?.sample?.data.typeform).answers;
  const fields = answers ? getSampleFields("typeform.answers", answers) : [];

  return (
    <ConnectionSetup
      nodeId={nodeId}
      link={link}
      service="Typeform"
      path="/api/webhooks/typeform"
      steps={TypeformSteps}
    >
      {fields.length > 0 && <SampleFields fields={fields} />}
    </ConnectionSetup>
  );
};
