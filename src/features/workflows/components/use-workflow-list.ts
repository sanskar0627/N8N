import { useSuspenseQuery } from "@tanstack/react-query";
import { useDeferredValue } from "react";
import { getExecutionPollInterval } from "@/features/executions/components/execution-view-utils";
import { shouldRetryQuery } from "@/hooks/query-errors";
import { useTRPC } from "@/trpc/client";
import { useWorkflowsParams } from "../hooks/use-workflows-params";

export const useWorkflowList = () => {
  const trpc = useTRPC();
  const [params] = useWorkflowsParams();
  const deferredParams = useDeferredValue(params);
  const query = useSuspenseQuery({
    ...trpc.workflows.getMany.queryOptions(deferredParams),
    retry: shouldRetryQuery,
    refetchInterval: ({ state }) =>
      getExecutionPollInterval(
        state.data?.items.flatMap(({ lastRun }) => lastRun ?? []) ?? [],
      ),
  });

  return { data: query.data, isStale: deferredParams !== params };
};
