"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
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
import { NodeType } from "@/generated/prisma/enums";
import { EMAIL_CONFIG } from "./config";
import { type EmailFormValues, emailFormSchema } from "./schema";

export const EmailDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const data = node.data as Partial<EmailFormValues>;
  const form = useForm<EmailFormValues>({
    resolver: zodResolver(
      emailFormSchema.superRefine(
        refineStep(takenNames, ["to", "subject", "content", "replyTo"]),
      ),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      credentialId: data.credentialId ?? "",
      to: data.to ?? "",
      subject: data.subject ?? "",
      content: data.content ?? "",
      from: data.from ?? "",
      replyTo: data.replyTo ?? "",
    },
  });
  const usesTestSender = !form.watch("from").trim();

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="Send an email with your Resend account."
      toNodeData={(values) => values}
      onClose={onClose}
    >
      <div className="space-y-3">
        <CredentialField
          form={form as unknown as CredentialForm}
          label="Resend key"
          type={getCredentialTypeForNode(NodeType.EMAIL)}
          hasStoredSecret={false}
        />
        <details className="text-sm text-muted-foreground">
          <summary className="w-fit cursor-pointer rounded-sm outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            How to get a key
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Create a free account at resend.com</li>
            <li>Open API Keys and create a key with sending access</li>
            <li>Copy the key and add it here</li>
          </ol>
        </details>
      </div>

      <TemplateField
        control={form.control}
        name="to"
        label="To"
        placeholder="you@example.com"
        groups={groups}
        description={
          usesTestSender
            ? "Without a domain of your own, use the address you signed up to Resend with. Other addresses are refused."
            : `Separate several addresses with commas, up to ${EMAIL_CONFIG.maxRecipients}.`
        }
      />

      <TemplateField
        control={form.control}
        name="subject"
        label="Subject"
        placeholder="New order received"
        groups={groups}
      />

      <TemplateField
        control={form.control}
        name="content"
        label="Message"
        placeholder={"Hi,\n\n..."}
        multiline
        groups={groups}
        description="Write plain text. Line breaks are kept."
      />

      <FormField
        control={form.control}
        name="from"
        render={({ field }) => (
          <FormItem>
            <FormLabel>From</FormLabel>
            <FormControl>
              <Input
                {...field}
                placeholder={EMAIL_CONFIG.defaultFrom}
                autoComplete="off"
              />
            </FormControl>
            <FormDescription>
              Leave empty to try it out with {EMAIL_CONFIG.defaultFrom}. To
              write to anyone, verify your domain at resend.com/domains and
              enter an address on it, such as Ada &lt;hello@yourdomain.com&gt;.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <TemplateField
        control={form.control}
        name="replyTo"
        label="Reply to"
        placeholder="you@example.com"
        groups={groups}
        description="Optional. Replies go here instead of the From address."
      />

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath={EMAIL_CONFIG.outputField}
      />
    </StepForm>
  );
};
