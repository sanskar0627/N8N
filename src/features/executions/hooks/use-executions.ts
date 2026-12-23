"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useDeferredValue } from "react";
import { shouldRetryQuery } from "@/hooks/query-errors";
import { useTRPC } from "@/trpc/client";
import { getExecutionPollInterval } from "../components/execution-view-utils";
import { useExecutionsParams } from "./use-executions-params";

export const useSuspenseExecutions = () => {
  const trpc = useTRPC();
  const [params] = useExecutionsParams();
  const deferredParams = useDeferredValue(params);
  const query = useSuspenseQuery({
    ...trpc.executions.getMany.queryOptions({
      page: deferredParams.page,
      pageSize: deferredParams.pageSize,
      search: deferredParams.search,
      workflowId: deferredParams.workflowId || undefined,
      status: deferredParams.status ?? undefined,
    }),
    retry: shouldRetryQuery,
    refetchInterval: ({ state }) =>
      getExecutionPollInterval(state.data?.items ?? []),
  });

  return { data: query.data, isStale: deferredParams !== params };
};

export const useSuspenseExecution = (id: string) => {
  const trpc = useTRPC();
  return useSuspenseQuery({
    ...trpc.executions.getOne.queryOptions({ id }),
    retry: shouldRetryQuery,
    refetchInterval: ({ state }) =>
      state.data ? getExecutionPollInterval([state.data]) : false,
  });
};
