import type { Metadata } from "next";
import type { SearchParams } from "nuqs/server";
import { QueryBoundary, QuietBoundary } from "@/components/query-boundary";
import { pathWithSearch } from "@/features/auth/lib/return-path";
import { requireSession } from "@/features/auth/server/session";
import {
  ExecutionsContainer,
  ExecutionsList,
  ExecutionsLoading,
  ExecutionsPagination,
} from "@/features/executions/components/executions";
import { executionsParamsLoader } from "@/features/executions/server/params-loader";
import { prefetchExecutions } from "@/features/executions/server/prefetch";
import { HydrateClient } from "@/trpc/server";

export const metadata: Metadata = { title: "Executions" };

interface PageProps {
  searchParams: Promise<SearchParams>;
}

const Page = async ({ searchParams }: PageProps) => {
  await requireSession(pathWithSearch("/executions", await searchParams));
  const params = await executionsParamsLoader(searchParams);
  prefetchExecutions({
    page: params.page,
    pageSize: params.pageSize,
    search: params.search,
    workflowId: params.workflowId || undefined,
    status: params.status ?? undefined,
  });

  return (
    <HydrateClient>
      <ExecutionsContainer
        pagination={
          <QuietBoundary>
            <ExecutionsPagination />
          </QuietBoundary>
        }
      >
        <QueryBoundary
          loading={<ExecutionsLoading />}
          errorMessage="Couldn't load your executions"
        >
          <ExecutionsList />
        </QueryBoundary>
      </ExecutionsContainer>
    </HydrateClient>
  );
};

export default Page;
