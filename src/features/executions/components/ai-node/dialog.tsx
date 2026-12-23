"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { ModelPicker } from "@/features/ai/components/model-picker";
import { useModels } from "@/features/ai/hooks/use-models";
import { AI_PROVIDERS, type AiProviderId } from "@/features/ai/providers";
import { useCredentialsByType } from "@/features/credentials/hooks/use-credentials";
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
import {
  type AiNodeType,
  getAiNodeConfig,
  getDefaultModel,
  JSON_OUTPUT_FIELD,
  resolveAiProvider,
} from "./config";
import { MoreOptions } from "./more-options";
import { ProviderField } from "./provider-field";
import {
  type AiNodeData,
  type AiNodeFormValues,
  aiNodeFormSchema,
} from "./schema";
import { useProviderSwitch } from "./use-provider-switch";

const storedKeyFormSchema = aiNodeFormSchema.extend({
  credentialId: z.string(),
});

const useSavedKeys = (providers: readonly AiProviderId[]) => {
  const [first, second] = providers;
  const firstKeys = useCredentialsByType(first).data;
  const secondKeys = useCredentialsByType(
    second ?? first,
    second !== undefined,
  ).data;
  return (provider: AiProviderId) =>
    provider === first ? firstKeys : secondKeys;
};

export const AiNodeDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const type = node.type as AiNodeType;
  const { providers, defaultProvider, vendor, outputField } =
    getAiNodeConfig(type);
  const data = node.data as Partial<AiNodeData>;
  const savedProvider = resolveAiProvider(type, node.data) ?? defaultProvider;
  const hasOwnKey = hasStoredSecret(node.data) && !data.credentialId;

  const form = useForm<AiNodeFormValues>({
    resolver: (values, context, options) =>
      zodResolver(
        (hasOwnKey && values.provider === defaultProvider
          ? storedKeyFormSchema
          : aiNodeFormSchema
        ).superRefine(refineStep(takenNames, ["systemPrompt", "userPrompt"])),
      )(values, context, options),
    defaultValues: {
      variableName: defaultVariableName,
      provider: savedProvider,
      credentialId: data.credentialId ?? "",
      model: data.model || getDefaultModel(type, savedProvider),
      systemPrompt: data.systemPrompt ?? "",
      userPrompt: data.userPrompt ?? "",
      temperature: data.temperature,
      maxOutputTokens: data.maxOutputTokens,
      answerAsJson: data.answerAsJson === true,
    },
  });

  const provider = form.watch("provider") ?? defaultProvider;
  const usesOwnKey = hasOwnKey && provider === defaultProvider;
  const { name, credentialLabel, setupSteps, maxTemperature } =
    AI_PROVIDERS[provider];
  const list = useModels(type, provider, form.watch("credentialId"));
  const isUntouched =
    !data.model ||
    (!data.credentialId &&
      !hasOwnKey &&
      data.model === getDefaultModel(type, savedProvider));
  const { switchTo, chooseModel, notice, isGone } = useProviderSwitch({
    type,
    form,
    provider,
    list,
    isModelChosen: !isUntouched,
  });
  const getSavedKeys = useSavedKeys(providers);
  const otherSaved =
    getSavedKeys(provider)?.length === 0
      ? providers.find((candidate) => getSavedKeys(candidate)?.length)
      : undefined;
  const connectThrough = (next: AiProviderId) =>
    switchTo(next, getSavedKeys(next)?.[0]?.id);

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="Write a prompt and pass the generated text to the next steps."
      toNodeData={(values) => values}
      onClose={onClose}
    >
      <ProviderField
        providers={providers}
        value={provider}
        onChange={connectThrough}
      />

      <div className="space-y-3">
        <CredentialField
          key={provider}
          form={form as unknown as CredentialForm}
          label={credentialLabel}
          type={provider}
          hasStoredSecret={usesOwnKey}
        />
        {otherSaved && !usesOwnKey && (
          <p className="text-sm text-muted-foreground">
            Your {AI_PROVIDERS[otherSaved].credentialLabel} is already saved.{" "}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              onClick={() => connectThrough(otherSaved)}
            >
              Use {AI_PROVIDERS[otherSaved].name} instead
            </Button>
          </p>
        )}
        <SetupHelp title="How to get a key" steps={setupSteps} />
      </div>

      <FormField
        control={form.control}
        name="model"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Model</FormLabel>
            <FormControl>
              <ModelPicker
                {...field}
                onChange={chooseModel}
                list={list}
                isMixed={provider === "OPENROUTER" && !vendor}
              />
            </FormControl>
            {isGone && (
              <p className="text-sm text-amber-700">
                {field.value === data.model
                  ? `${name} no longer offers ${field.value} with this key. Choose another model.`
                  : `${field.value} isn't in the list from ${name}. Keep it only if you know it works.`}
              </p>
            )}
            {notice && (
              <p aria-live="polite" className="text-sm text-muted-foreground">
                {notice}
              </p>
            )}
            {list.note && !list.isLoading && !notice && (
              <p className="text-sm text-muted-foreground">
                {list.note}{" "}
                {list.retry && (
                  <button
                    type="button"
                    className="underline"
                    onClick={list.retry}
                  >
                    Try again
                  </button>
                )}
              </p>
            )}
            <FormMessage />
          </FormItem>
        )}
      />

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

      <MoreOptions form={form} maxTemperature={maxTemperature} />

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath={
          form.watch("answerAsJson")
            ? `${JSON_OUTPUT_FIELD}.fieldName`
            : outputField
        }
      />
    </StepForm>
  );
};
