import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { useRefreshShell } from "@/features/account/hooks/use-shell";
import { getLiveData, withoutLiveData } from "@/features/editor/lib/live-data";
import { useRefreshPausedSchedules } from "@/features/triggers/hooks/use-paused-schedules";
import { useTRPC } from "@/trpc/client";

export const useSuspenseWorkflow = (id: string) => {
  const trpc = useTRPC();

  return useSuspenseQuery({
    ...trpc.workflows.getOne.queryOptions({ id }),
    refetchOnWindowFocus: "always",
  });
};

const useNewWorkflowOptions = (failure: string) => {
  const refreshShell = useRefreshShell();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  return {
    onSuccess: () => {
      refreshShell();
      queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
    },
    onError: (error: { message: string; data?: { code: string } | null }) => {
      if (error.data?.code === "FORBIDDEN") return;
      toast.error(failure, { description: error.message });
    },
  };
};

export const useCreateWorkflow = () => {
  const trpc = useTRPC();
  const options = useNewWorkflowOptions("Couldn't create the workflow");
  return useMutation(trpc.workflows.create.mutationOptions(options));
};

export const useCreateFromTemplate = () => {
  const trpc = useTRPC();
  const options = useNewWorkflowOptions("Couldn't create the workflow");
  return useMutation(
    trpc.workflows.createFromTemplate.mutationOptions(options),
  );
};

export const useDuplicateWorkflow = () => {
  const trpc = useTRPC();
  const options = useNewWorkflowOptions("Couldn't duplicate the workflow");
  return useMutation(trpc.workflows.duplicate.mutationOptions(options));
};

export const useRemoveWorkflow = () => {
  const refreshShell = useRefreshShell();
  const trpc = useTRPC();
  const refreshPausedSchedules = useRefreshPausedSchedules();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.workflows.remove.mutationOptions({
      onSuccess: (data) => {
        toast.success(`"${data.name}" deleted`);
        refreshPausedSchedules();
        refreshShell();
        queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
        queryClient.invalidateQueries(trpc.executions.pathFilter());
        queryClient.removeQueries(
          trpc.workflows.getOne.queryFilter({ id: data.id }),
        );
      },
      onError: (error) => {
        if (error.data?.code === "NOT_FOUND") {
          refreshShell();
          queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
          return;
        }
        toast.error("Couldn't delete the workflow", {
          description: error.message,
        });
      },
    }),
  );
};

export const useUpdateWorkflowName = () => {
  const refreshShell = useRefreshShell();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  return useMutation(
    trpc.workflows.updateName.mutationOptions({
      onSuccess: (data) => {
        toast.success(`Renamed to "${data.name}"`);
        queryClient.setQueryData(
          trpc.workflows.getOne.queryKey({ id: data.id }),
          (old) => (old ? { ...old, name: data.name } : old),
        );
        refreshShell();
        queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
        queryClient.invalidateQueries(trpc.executions.pathFilter());
      },
      onError: (error) => {
        toast.error("Couldn't rename the workflow", {
          description: error.message,
        });
      },
    }),
  );
};

export const usePatchCachedNode = (workflowId: string) => {
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  return useCallback(
    (nodeId: string, values: Record<string, unknown>) => {
      queryClient.setQueryData(
        trpc.workflows.getOne.queryKey({ id: workflowId }),
        (old) =>
          old && {
            ...old,
            nodes: old.nodes.map((node) =>
              node.id === nodeId
                ? { ...node, data: { ...node.data, ...values } }
                : node,
            ),
          },
      );
    },
    [queryClient, trpc, workflowId],
  );
};

export const useUpdateWorkflow = () => {
  const refreshShell = useRefreshShell();
  const queryClient = useQueryClient();
  const refreshPausedSchedules = useRefreshPausedSchedules();
  const trpc = useTRPC();

  return useMutation(
    trpc.workflows.update.mutationOptions({
      onSuccess: async (data, variables) => {
        const getOne = trpc.workflows.getOne.queryFilter({ id: data.id });
        await queryClient.cancelQueries(getOne);
        queryClient.setQueryData(
          trpc.workflows.getOne.queryKey({ id: data.id }),
          (old) =>
            old && {
              ...old,
              nodes: variables.nodes.map((node) => ({
                id: node.id,
                type: node.type ?? undefined,
                position: node.position,
                data: {
                  ...withoutLiveData(node.data ?? {}),
                  ...getLiveData(
                    old.nodes.find((known) => known.id === node.id)?.data,
                  ),
                },
              })),
              edges: variables.edges.map((edge) => ({
                id: `${edge.source}->${edge.target}`,
                source: edge.source,
                target: edge.target,
                sourceHandle: edge.sourceHandle,
                targetHandle: edge.targetHandle,
              })),
            },
        );
        refreshShell();
        queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
        refreshPausedSchedules();
      },
    }),
  );
};

export const useExecuteWorkflow = () => {
  const refreshShell = useRefreshShell();
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.workflows.execute.mutationOptions({
      onSuccess: () => {
        refreshShell();
        queryClient.invalidateQueries(trpc.executions.pathFilter());
      },
    }),
  );
};
