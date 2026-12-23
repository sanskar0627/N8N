import { useSuspenseQuery } from "@tanstack/react-query";
import { useDeferredValue } from "react";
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
  });

  return { data: query.data, isStale: deferredParams !== params };
};
