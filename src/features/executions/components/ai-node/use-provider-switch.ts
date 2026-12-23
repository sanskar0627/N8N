"use client";

import { useEffect, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { ModelsState } from "@/features/ai/hooks/use-models";
import { findModel, mapModel } from "@/features/ai/lib/model-ids";
import { chooseOfferedModel } from "@/features/ai/lib/model-list";
import { AI_PROVIDERS, type AiProviderId } from "@/features/ai/providers";
import { type AiNodeType, getDefaultModel } from "./config";
import type { AiNodeFormValues } from "./schema";

type Choice = { credentialId: string; model: string };

export const useProviderSwitch = ({
  type,
  form,
  provider,
  list,
  isModelChosen,
}: {
  type: AiNodeType;
  form: UseFormReturn<AiNodeFormValues>;
  provider: AiProviderId;
  list: ModelsState;
  isModelChosen: boolean;
}) => {
  const earlier = useRef<Partial<Record<AiProviderId, Choice>>>({});
  const [isChosen, setIsChosen] = useState(isModelChosen);
  const [notice, setNotice] = useState<string | null>(null);
  const model = form.watch("model");
  const { isLive, models, suggested } = list;

  useEffect(() => {
    if (isChosen || !isLive || findModel(models, model)) return;
    const offered = chooseOfferedModel(
      models,
      getDefaultModel(type, provider),
      suggested,
    );
    if (!offered) return;
    form.resetField("model", { defaultValue: offered.id });
    setNotice(
      `${model} isn't available from ${AI_PROVIDERS[provider].name} any more, so we picked ${offered.name}.`,
    );
  }, [form, isChosen, isLive, model, models, provider, suggested, type]);

  const switchTo = (next: AiProviderId, savedKeyId = "") => {
    const { credentialId, model: current } = form.getValues();
    earlier.current[provider] = { credentialId, model: current };
    const before = earlier.current[next];
    const mapped = mapModel(current, provider, next);
    const chosen = before?.model ?? mapped ?? getDefaultModel(type, next);
    const options = { shouldDirty: true };
    form.setValue("provider", next, options);
    form.setValue("credentialId", before?.credentialId || savedKeyId, options);
    form.setValue("model", chosen, options);
    form.clearErrors(["credentialId", "model"]);
    setIsChosen(false);
    setNotice(
      before || mapped
        ? null
        : `${current} isn't available through ${AI_PROVIDERS[next].name}, so we picked ${findModel(AI_PROVIDERS[next].suggestedModels, chosen)?.name ?? chosen}.`,
    );
  };

  const chooseModel = (id: string) => {
    form.setValue("model", id, { shouldDirty: true, shouldValidate: true });
    setIsChosen(true);
    setNotice(null);
  };

  const isGone = isChosen && isLive && !findModel(models, model);

  return { switchTo, chooseModel, notice, isGone };
};
