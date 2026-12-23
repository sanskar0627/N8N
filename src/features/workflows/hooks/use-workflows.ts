import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "@/trpc/client";
import { useWorkflowsParams } from "./use-workflows-params";

export const useSuspenseWorkflow = (id: string) => {
  const trpc = useTRPC();

  return useSuspenseQuery(trpc.workflows.getOne.queryOptions({ id }));
};

export const useCreateWorkflow = () => {
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  return useMutation(
    trpc.workflows.create.mutationOptions({
      onSuccess: (data) => {
        toast.success(`Workflow "${data.name}" created`);
        queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
      },
      onError: (error) => {
        if (error.data?.code === "FORBIDDEN") return;
        toast.error(`Failed to create workflow: ${error.message}`);
      },
    }),
  );
};

export const useRemoveWorkflow = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.workflows.remove.mutationOptions({
      onSuccess: (data) => {
        toast.success(`Workflow "${data.name}" removed`);
        queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
        queryClient.invalidateQueries(trpc.executions.pathFilter());
        queryClient.removeQueries(
          trpc.workflows.getOne.queryFilter({ id: data.id }),
        );
      },
      onError: (error) => {
        toast.error(`Failed to remove workflow: ${error.message}`);
      },
    }),
  );
};

export const useUpdateWorkflowName = () => {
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
        queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
        queryClient.invalidateQueries(trpc.executions.pathFilter());
      },
      onError: (error) => {
        toast.error(`Failed to rename workflow: ${error.message}`);
      },
    }),
  );
};

export const useUpdateWorkflow = () => {
  const queryClient = useQueryClient();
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
                data: node.data ?? {},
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
        queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
      },
    }),
  );
};

export const useExecuteWorkflow = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.workflows.execute.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.executions.pathFilter());
      },
    }),
  );
};
