"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  type AiNodeType,
  getAiNodeConfig,
  getSuggestedModels,
} from "@/features/executions/components/ai-node/config";
import { useTRPC } from "@/trpc/client";
import { limitToVendor } from "../lib/model-list";
import { AI_PROVIDERS, type AiProviderId } from "../providers";

const FRESH_MS = 10 * 60_000;

const PROBLEMS = {
  rejected: (name: string) =>
    `${name} didn't accept this key, so these are only suggestions. Check the credential.`,
  busy: (name: string) =>
    `${name} is busy, so these are only suggestions for now.`,
  unavailable: (name: string) =>
    `Couldn't load the list from ${name}, so these are only suggestions for now.`,
};

export const useModels = (
  type: AiNodeType,
  provider: AiProviderId,
  credentialId: string,
) => {
  const trpc = useTRPC();
  const needsKey = provider !== "OPENROUTER";
  const isEnabled = !needsKey || Boolean(credentialId);
  const query = useQuery({
    ...trpc.ai.listModels.queryOptions({
      provider,
      credentialId: needsKey ? credentialId || undefined : undefined,
    }),
    enabled: isEnabled,
    retry: false,
    staleTime: ({ state }) => (state.data?.models.length ? FRESH_MS : 0),
    refetchOnWindowFocus: false,
  });

  const { vendor } = getAiNodeConfig(type);
  const loaded = isEnabled ? query.data?.models : undefined;
  const live = useMemo(
    () => limitToVendor(loaded ?? [], needsKey ? undefined : vendor),
    [loaded, needsKey, vendor],
  );
  const suggested = useMemo(
    () => getSuggestedModels(type, provider),
    [type, provider],
  );

  const { name } = AI_PROVIDERS[provider];
  const problem = query.isError
    ? "unavailable"
    : (query.data?.problem ?? (loaded ? "unavailable" : null));
  const isLive = live.length > 0;

  return {
    isLive,
    isLoading: isEnabled && query.isFetching && !isLive,
    models: isLive ? live : suggested,
    suggested,
    note: isLive
      ? null
      : isEnabled
        ? problem && PROBLEMS[problem](name)
        : `These are only suggestions. Add your ${AI_PROVIDERS[provider].credentialLabel} to see every model it can use.`,
    retry: problem && isEnabled && !isLive ? () => query.refetch() : null,
  };
};

export type ModelsState = ReturnType<typeof useModels>;
