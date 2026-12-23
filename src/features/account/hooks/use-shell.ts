import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { getExecutionPollInterval } from "@/features/executions/components/execution-view-utils";
import { useTRPC } from "@/trpc/client";

const BACKGROUND_REFRESH_MS = 60_000;

export const useShell = () => {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery({
    ...trpc.account.shell.queryOptions(),
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state }) =>
      getExecutionPollInterval(
        (state.data?.recent ?? []).flatMap(({ status, startedAt }) =>
          status && startedAt ? [{ status, startedAt }] : [],
        ),
      ) || BACKGROUND_REFRESH_MS,
  });
  return data;
};

export const useRefreshShell = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries(trpc.account.shell.queryFilter()),
    [queryClient, trpc],
  );
};

export const useSavedTimeZone = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const subscribe = useCallback(
    (listener: () => void) => queryClient.getQueryCache().subscribe(listener),
    [queryClient],
  );
  return useSyncExternalStore(
    subscribe,
    () =>
      queryClient.getQueryData(trpc.account.shell.queryKey())?.preferences
        .timeZone ?? undefined,
    () => undefined,
  );
};
