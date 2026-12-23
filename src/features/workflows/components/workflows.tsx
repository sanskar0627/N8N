"use client";

import { useQueryClient } from "@tanstack/react-query";
import { WorkflowIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import type React from "react";
import { useRef } from "react";
import {
  EmptyView,
  EntityContainer,
  EntityCreateButton,
  EntityHeader,
  EntityItem,
  EntityList,
  EntityListSkeleton,
  EntityPagination,
  EntitySearch,
  NoResultsView,
} from "@/components/entity-components";
import { RelativeTime } from "@/components/relative-time";
import type { Workflow } from "@/generated/prisma/client";
import { useEntitySearch } from "@/hooks/use-entity-search";
import { usePageCorrection } from "@/hooks/use-page-correction";
import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import { useTRPC } from "@/trpc/client";
import { useCreateWorkflow, useRemoveWorkflow } from "../hooks/use-workflows";
import { useWorkflowsParams } from "../hooks/use-workflows-params";
import { useWorkflowList } from "./use-workflow-list";

export const WorkflowsSearch = () => {
  const [params, setParams] = useWorkflowsParams();
  const { searchValue, onSearchChange } = useEntitySearch({
    params,
    setParams,
  });

  return (
    <EntitySearch
      value={searchValue}
      onChange={onSearchChange}
      placeholder="Search workflows"
    />
  );
};

export const WorkflowsList = () => {
  const { data, isStale } = useWorkflowList();
  const [params, setParams] = useWorkflowsParams();
  usePageCorrection(data, (page) => setParams({ page }));

  return (
    <EntityList
      items={data.items}
      isStale={isStale}
      getKey={(workflow) => workflow.id}
      renderItem={(workflow) => <WorkflowItem data={workflow} />}
      emptyView={
        data.totalCount > 0 ? (
          <WorkflowsLoading />
        ) : params.search ? (
          <NoResultsView
            title={`No workflows match "${params.search}"`}
            onClear={() => setParams({ search: "", page: 1 })}
          />
        ) : (
          <WorkflowsEmpty />
        )
      }
    />
  );
};

export const WorkflowsHeader = () => (
  <EntityHeader
    title="Workflows"
    description="Create and manage your workflows"
  />
);

const useCreateAndOpenWorkflow = () => {
  const createWorkflow = useCreateWorkflow();
  const router = useRouter();
  const { handleError, modal } = useUpgradeModal();
  const isBusy = useRef(false);

  const create = () => {
    if (isBusy.current) return;
    isBusy.current = true;

    createWorkflow.mutate(undefined, {
      onSuccess: (data) => router.push(`/workflows/${data.id}`),
      onError: (error) => {
        isBusy.current = false;
        handleError(error);
      },
    });
  };

  return {
    modal,
    create,
    isPending: createWorkflow.isPending || createWorkflow.isSuccess,
  };
};

export const WorkflowsCreateButton = ({ disabled }: { disabled?: boolean }) => {
  const { create, isPending, modal } = useCreateAndOpenWorkflow();

  return (
    <>
      {modal}
      <EntityCreateButton
        label="New workflow"
        onClick={create}
        disabled={disabled}
        isCreating={isPending}
      />
    </>
  );
};

export const WorkflowsPagination = () => {
  const { data, isStale } = useWorkflowList();
  const [, setParams] = useWorkflowsParams();

  return (
    <EntityPagination
      disabled={isStale}
      totalPages={data.totalPages}
      totalCount={data.totalCount}
      noun="workflow"
      page={data.page}
      onPageChange={(page) => setParams({ page }, { history: "push" })}
    />
  );
};

export const WorkflowsLoading = () => (
  <EntityListSkeleton label="Loading workflows" />
);

export const WorkflowsEmpty = () => {
  const { create, isPending, modal } = useCreateAndOpenWorkflow();

  return (
    <>
      {modal}
      <EmptyView
        onNew={create}
        isPending={isPending}
        title="No workflows yet"
        actionLabel="Create your first workflow"
        message="Pick a trigger, connect AI and apps on the canvas, then run it."
      />
    </>
  );
};

export const WorkflowItem = ({ data }: { data: Workflow }) => {
  const removeWorkflow = useRemoveWorkflow();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  return (
    <EntityItem
      href={`/workflows/${data.id}`}
      title={data.name}
      subtitle={
        <>
          Updated <RelativeTime value={data.updatedAt} /> · Created{" "}
          <RelativeTime value={data.createdAt} />
        </>
      }
      image={<WorkflowIcon className="size-4" />}
      onRemove={() =>
        removeWorkflow.mutateAsync(
          { id: data.id },
          {
            onError: (error) => {
              if (error.data?.code === "NOT_FOUND") {
                queryClient.invalidateQueries(
                  trpc.workflows.getMany.pathFilter(),
                );
              }
            },
          },
        )
      }
      removeDescription="Its past executions are deleted too, and any webhook pointing at it stops working. This can't be undone."
      isRemoving={removeWorkflow.isPending || removeWorkflow.isSuccess}
    />
  );
};

export const WorkflowsContainer = ({
  children,
  pagination,
}: {
  children: React.ReactNode;
  pagination: React.ReactNode;
}) => {
  return (
    <EntityContainer
      header={<WorkflowsHeader />}
      search={<WorkflowsSearch />}
      action={<WorkflowsCreateButton />}
      pagination={pagination}
    >
      {children}
    </EntityContainer>
  );
};
