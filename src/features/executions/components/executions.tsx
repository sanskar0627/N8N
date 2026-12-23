"use client";

import { HistoryIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import type React from "react";
import {
  EmptyView,
  EntityContainer,
  EntityHeader,
  EntityItem,
  EntityList,
  EntityListSkeleton,
  EntityPagination,
  EntitySearch,
  NoResultsView,
} from "@/components/entity-components";
import { RelativeTime } from "@/components/relative-time";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ExecutionStatus } from "@/generated/prisma/enums";
import { useEntitySearch } from "@/hooks/use-entity-search";
import { usePageCorrection } from "@/hooks/use-page-correction";
import { useSuspenseExecutions } from "../hooks/use-executions";
import { useExecutionsParams } from "../hooks/use-executions-params";
import {
  formatExecutionDuration,
  formatExecutionStatus,
} from "../lib/format-execution";
import { EXECUTION_STATUS_FILTERS } from "../params";
import { ExecutionStatusBadge, ExecutionStatusIcon } from "./execution-status";

export const ExecutionsSearch = () => {
  const [params, setParams] = useExecutionsParams();
  const { searchValue, onSearchChange } = useEntitySearch({
    params,
    setParams,
  });

  return (
    <>
      <Select
        value={params.status ?? "all"}
        onValueChange={(value) =>
          setParams({
            page: 1,
            status:
              value === "all"
                ? null
                : (value as (typeof EXECUTION_STATUS_FILTERS)[number]),
          })
        }
      >
        <SelectTrigger
          size="sm"
          aria-label="Filter by status"
          className="w-full bg-background shadow-none data-[size=sm]:h-9 sm:w-40 md:data-[size=sm]:h-8"
        >
          <SelectValue placeholder="All statuses" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          {EXECUTION_STATUS_FILTERS.map((status) => (
            <SelectItem key={status} value={status}>
              {formatExecutionStatus(status)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <EntitySearch
        value={searchValue}
        onChange={onSearchChange}
        placeholder="Search by workflow"
      />
    </>
  );
};

const NO_FILTERS = { search: "", status: null, workflowId: "", page: 1 };

export const ExecutionsList = () => {
  const { data, isStale } = useSuspenseExecutions();
  const [params, setParams] = useExecutionsParams();
  usePageCorrection(data, (page) => setParams({ page }));
  const isFiltered = Boolean(
    params.search || params.status || params.workflowId,
  );

  return (
    <>
      {params.workflowId && (
        <div className="mb-3 flex min-w-0 items-center gap-2 text-sm">
          <span className="truncate text-muted-foreground">
            {data.items[0]
              ? `Runs of ${data.items[0].workflow.name}`
              : "Runs of one workflow"}
          </span>
          <Button
            variant="outline"
            size="xs"
            onClick={() => setParams({ workflowId: "", page: 1 })}
          >
            <XIcon />
            Show all
          </Button>
        </div>
      )}
      <EntityList
        items={data.items}
        isStale={isStale}
        getKey={(execution) => execution.id}
        renderItem={(execution) => <ExecutionItem data={execution} />}
        emptyView={
          data.totalCount > 0 ? (
            <ExecutionsLoading />
          ) : isFiltered ? (
            <NoResultsView
              title="No executions match these filters"
              clearLabel="Clear filters"
              onClear={() => setParams(NO_FILTERS)}
            />
          ) : (
            <ExecutionsEmpty />
          )
        }
      />
    </>
  );
};

export const ExecutionsHeader = () => (
  <EntityHeader
    title="Executions"
    description="Review recent workflow runs, errors, and outputs"
  />
);

export const ExecutionsPagination = () => {
  const { data, isStale } = useSuspenseExecutions();
  const [, setParams] = useExecutionsParams();

  return (
    <EntityPagination
      disabled={isStale}
      totalPages={data.totalPages}
      totalCount={data.totalCount}
      noun="execution"
      page={data.page}
      onPageChange={(page) => setParams({ page }, { history: "push" })}
    />
  );
};

export const ExecutionsLoading = () => (
  <EntityListSkeleton label="Loading executions" />
);

export const ExecutionsEmpty = () => {
  const router = useRouter();

  return (
    <EmptyView
      onNew={() => router.push("/workflows")}
      icon={<HistoryIcon className="size-6" />}
      title="No executions yet"
      actionLabel="Go to workflows"
      message="Run a workflow and its status, duration, and output will show up here."
    />
  );
};

type ExecutionListItem = {
  id: string;
  status: ExecutionStatus;
  startedAt: Date;
  completedAt: Date | null;
  error: string | null;
  workflow: {
    id: string;
    name: string;
  };
};

const ExecutionItem = ({ data }: { data: ExecutionListItem }) => {
  const duration = formatExecutionDuration(data.startedAt, data.completedAt);

  return (
    <EntityItem
      href={`/executions/${data.id}`}
      title={data.workflow.name}
      subtitle={
        <>
          <RelativeTime value={data.startedAt} />
          {duration && ` · Took ${duration}`}
          {data.status === "FAILED" && data.error && ` · ${data.error}`}
        </>
      }
      image={<ExecutionStatusIcon status={data.status} />}
      actions={<ExecutionStatusBadge status={data.status} />}
    />
  );
};

export const ExecutionsContainer = ({
  children,
  pagination,
}: {
  children: React.ReactNode;
  pagination: React.ReactNode;
}) => (
  <EntityContainer
    header={<ExecutionsHeader />}
    search={<ExecutionsSearch />}
    pagination={pagination}
  >
    {children}
  </EntityContainer>
);
