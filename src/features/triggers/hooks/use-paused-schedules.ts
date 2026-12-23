import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useTRPC } from "@/trpc/client";

export const usePausedSchedules = () => {
  const trpc = useTRPC();
  const { data } = useQuery(
    trpc.billing.pausedSchedules.queryOptions(undefined, { retry: false }),
  );
  return data ?? [];
};

export const useIsSchedulePaused = (nodeId: string, isSchedule = true) => {
  const trpc = useTRPC();
  const { data } = useQuery(
    trpc.billing.pausedSchedules.queryOptions(undefined, {
      retry: false,
      enabled: isSchedule,
      select: (paused) => paused.some((entry) => entry.nodeId === nodeId),
    }),
  );
  return isSchedule && data === true;
};

export const useRefreshPausedSchedules = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries(
          trpc.billing.pausedSchedules.queryFilter(),
        ),
        queryClient.invalidateQueries(trpc.account.shell.queryFilter()),
      ]),
    [queryClient, trpc],
  );
};
