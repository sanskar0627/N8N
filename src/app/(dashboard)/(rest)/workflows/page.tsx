import type { Metadata } from "next";
import type { SearchParams } from "nuqs/server";
import { QueryBoundary, QuietBoundary } from "@/components/query-boundary";
import { pathWithSearch } from "@/features/auth/lib/return-path";
import { requireSession } from "@/features/auth/server/session";
import {
  WorkflowsContainer,
  WorkflowsList,
  WorkflowsLoading,
  WorkflowsPagination,
} from "@/features/workflows/components/workflows";
import { workflowsParamsLoader } from "@/features/workflows/server/params-loader";
import { prefetchWorkflows } from "@/features/workflows/server/prefetch";
import { HydrateClient } from "@/trpc/server";

export const metadata: Metadata = { title: "Workflows" };

interface PageProps {
  searchParams: Promise<SearchParams>;
}

const Page = async ({ searchParams }: PageProps) => {
  await requireSession(pathWithSearch("/workflows", await searchParams));
  const params = await workflowsParamsLoader(searchParams);
  prefetchWorkflows(params);

  return (
    <HydrateClient>
      <WorkflowsContainer
        pagination={
          <QuietBoundary>
            <WorkflowsPagination />
          </QuietBoundary>
        }
      >
        <QueryBoundary
          loading={<WorkflowsLoading />}
          errorMessage="Couldn't load your workflows"
        >
          <WorkflowsList />
        </QueryBoundary>
      </WorkflowsContainer>
    </HydrateClient>
  );
};

export default Page;
