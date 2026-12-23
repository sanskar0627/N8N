"use client";

import dynamic from "next/dynamic";
import type React from "react";
import { useEffect, useState } from "react";
import {
  EntityContainer,
  EntityCreateButton,
  EntityHeader,
  EntityList,
  EntityListSkeleton,
  EntityPagination,
  EntitySearch,
  NoResultsView,
} from "@/components/entity-components";
import { FREE_SCHEDULE_LIMIT } from "@/config/constants";
import { PausedNotice } from "@/features/triggers/components/paused-notice";
import { usePausedSchedules } from "@/features/triggers/hooks/use-paused-schedules";
import { useEntitySearch } from "@/hooks/use-entity-search";
import { usePageCorrection } from "@/hooks/use-page-correction";
import { useWorkflowsParams } from "../hooks/use-workflows-params";
import { useWorkflowList } from "./use-workflow-list";
import { WorkflowItem } from "./workflow-item";

const loadTemplatePicker = () => import("./template-picker");
const TemplateDialog = dynamic(() =>
  loadTemplatePicker().then((module) => module.TemplateDialog),
);
const TemplateGrid = dynamic(() =>
  loadTemplatePicker().then((module) => module.TemplateGrid),
);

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

const PausedSchedulesNotice = () => {
  const { length: count } = usePausedSchedules();
  if (count === 0) return null;

  return (
    <div className="mb-3">
      <PausedNotice
        title={`${count} ${count === 1 ? "schedule is" : "schedules are"} paused`}
      >
        The free plan runs {FREE_SCHEDULE_LIMIT} schedules at a time, starting
        with the ones you turned on first. The rest start again by themselves
        when you upgrade.
      </PausedNotice>
    </div>
  );
};

export const WorkflowsList = () => {
  const { data, isStale } = useWorkflowList();
  const [params, setParams] = useWorkflowsParams();
  usePageCorrection(data, (page) => setParams({ page }));

  return (
    <>
      <PausedSchedulesNotice />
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
    </>
  );
};

export const WorkflowsHeader = () => (
  <EntityHeader
    title="Workflows"
    description="Steps that run for you, one after another"
  />
);

export const WorkflowsCreateButton = ({ disabled }: { disabled?: boolean }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), 1_500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <EntityCreateButton
        label="New workflow"
        onClick={() => {
          setIsReady(true);
          setIsOpen(true);
        }}
        disabled={disabled}
      />
      {isReady && <TemplateDialog open={isOpen} onOpenChange={setIsOpen} />}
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

export const WorkflowsEmpty = () => (
  <section className="mb-auto space-y-5 pb-4">
    <div className="space-y-1">
      <h2 className="text-lg font-semibold tracking-tight">
        Pick your first workflow
      </h2>
      <p className="max-w-prose text-sm text-muted-foreground">
        A workflow is a chain of steps that runs for you. New here? Choose one
        that works right away and press run.
      </p>
    </div>
    <TemplateGrid />
  </section>
);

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
