"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { getCredentialTypeForNode } from "@/features/credentials/config";
import {
  CredentialField,
  type CredentialForm,
} from "@/features/editor/components/credential-field";
import { StepForm } from "@/features/editor/components/step-form";
import { TemplateField } from "@/features/editor/components/template-field";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import { hasStoredSecret } from "@/features/workflows/lib/stored-secret";
import { WEBHOOK_MESSAGE_CONFIG, type WebhookMessageNodeType } from "./config";
import {
  type WebhookMessageData,
  type WebhookMessageFormValues,
  webhookMessageFormSchema,
} from "./schema";

export const WebhookMessageDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const nodeType = node.type as WebhookMessageNodeType;
  const config = WEBHOOK_MESSAGE_CONFIG[nodeType];
  const data = node.data as Partial<WebhookMessageData>;
  const usesStoredSecret = hasStoredSecret(node.data) && !data.credentialId;

  const schema = webhookMessageFormSchema(nodeType);
  const form = useForm<WebhookMessageFormValues>({
    resolver: zodResolver(
      (usesStoredSecret
        ? schema.extend({ credentialId: z.string() })
        : schema
      ).superRefine(refineStep(takenNames, ["content", "username"])),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      credentialId: data.credentialId ?? "",
      content: data.content ?? "",
      username: data.username ?? "",
    },
  });

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description={`Send a message to a ${config.name} channel.`}
      toNodeData={({ username, ...values }) =>
        config.hasUsername ? { ...values, username } : values
      }
      onClose={onClose}
    >
      <div className="space-y-3">
        <CredentialField
          form={form as unknown as CredentialForm}
          label={config.credentialLabel}
          type={getCredentialTypeForNode(nodeType)}
          hasStoredSecret={usesStoredSecret}
        />
        <details className="text-sm text-muted-foreground">
          <summary className="w-fit cursor-pointer rounded-sm outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            How to get a webhook URL
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {config.setupSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>
      </div>

      <TemplateField
        control={form.control}
        name="content"
        label="Message"
        placeholder="New signup: ..."
        multiline
        groups={groups}
        description={`${config.name} accepts up to ${config.contentMax.toLocaleString("en-US")} characters. Anything longer is cut off.`}
      />

      {config.hasUsername && (
        <TemplateField
          control={form.control}
          name="username"
          label="Bot name"
          placeholder="M9M"
          groups={groups}
          description="Optional. Shown as the sender."
        />
      )}

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath={config.outputField}
      />
    </StepForm>
  );
};
