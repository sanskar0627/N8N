"use client";

import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";

const LOOKUP = {
  staleTime: 5 * 60_000,
  retry: false,
  refetchOnWindowFocus: false,
} as const;

export const useGithubRepos = (credentialId: string) => {
  const trpc = useTRPC();
  return useQuery({
    ...trpc.stepOptions.githubRepos.queryOptions({ credentialId }),
    ...LOOKUP,
    enabled: credentialId !== "",
  });
};

export const useNotionDatabases = (credentialId: string) => {
  const trpc = useTRPC();
  return useQuery({
    ...trpc.stepOptions.notionDatabases.queryOptions({ credentialId }),
    ...LOOKUP,
    enabled: credentialId !== "",
  });
};

export const useNotionFields = (credentialId: string, dataSourceId: string) => {
  const trpc = useTRPC();
  return useQuery({
    ...trpc.stepOptions.notionFields.queryOptions({
      credentialId,
      dataSourceId,
    }),
    ...LOOKUP,
    enabled: credentialId !== "" && dataSourceId !== "",
  });
};

export const useAirtableBases = (credentialId: string) => {
  const trpc = useTRPC();
  return useQuery({
    ...trpc.stepOptions.airtableBases.queryOptions({ credentialId }),
    ...LOOKUP,
    enabled: credentialId !== "",
  });
};

export const useAirtableTables = (credentialId: string, baseId: string) => {
  const trpc = useTRPC();
  return useQuery({
    ...trpc.stepOptions.airtableTables.queryOptions({ credentialId, baseId }),
    ...LOOKUP,
    enabled: credentialId !== "" && baseId !== "",
  });
};
