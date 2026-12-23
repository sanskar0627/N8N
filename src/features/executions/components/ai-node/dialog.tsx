"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  CredentialField,
  type CredentialForm,
} from "@/features/editor/components/credential-field";
import { SetupHelp } from "@/features/editor/components/setup-help";
import { StepForm } from "@/features/editor/components/step-form";
import { TemplateField } from "@/features/editor/components/template-field";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import { hasStoredSecret } from "@/features/workflows/lib/stored-secret";
import { AI_NODE_CONFIG, type AiNodeType } from "./config";
import {
  type AiNodeData,
  type AiNodeFormValues,
  aiNodeFormSchema,
} from "./schema";

const legacyFormSchema = aiNodeFormSchema.extend({ credentialId: z.string() });

export const AiNodeDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const config = AI_NODE_CONFIG[node.type as AiNodeType];
  const data = node.data as Partial<AiNodeData>;
  const modelListId = useId();
  const usesStoredSecret = hasStoredSecret(node.data) && !data.credentialId;

  const form = useForm<AiNodeFormValues>({
    resolver: zodResolver(
      (usesStoredSecret ? legacyFormSchema : aiNodeFormSchema).superRefine(
        refineStep(takenNames, ["systemPrompt", "userPrompt"]),
      ),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      credentialId: data.credentialId ?? "",
      model: data.model || config.defaultModel,
      systemPrompt: data.systemPrompt ?? "",
      userPrompt: data.userPrompt ?? "",
    },
  });

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="Write a prompt and pass the generated text to the next steps."
      toNodeData={(values) => values}
      onClose={onClose}
    >
      <div className="space-y-3">
        <CredentialField
          form={form as unknown as CredentialForm}
          label={config.credentialLabel}
          type={config.credentialType}
          hasStoredSecret={usesStoredSecret}
        />
        <SetupHelp title="How to get a key" steps={config.setupSteps} />
      </div>

      <TemplateField
        control={form.control}
        name="userPrompt"
        label="Prompt"
        placeholder="Summarize this in two sentences: ..."
        multiline
        groups={groups}
      />

      <TemplateField
        control={form.control}
        name="systemPrompt"
        label="Instructions"
        placeholder="You are a helpful assistant."
        multiline
        className="min-h-20"
        groups={groups}
        description="Optional. How the AI should behave, such as its role and tone."
      />

      <FormField
        control={form.control}
        name="model"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Model</FormLabel>
            <FormControl>
              <Input
                {...field}
                list={modelListId}
                placeholder={config.defaultModel}
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-sm"
              />
            </FormControl>
            <datalist id={modelListId}>
              {config.models.map((model) => (
                <option key={model} value={model} />
              ))}
            </datalist>
            <FormDescription>{config.modelHint}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath={config.outputField}
      />
    </StepForm>
  );
};
