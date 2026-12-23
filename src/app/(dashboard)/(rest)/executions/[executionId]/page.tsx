import { TRPCError } from "@trpc/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DetailPage, DetailSkeleton } from "@/components/detail-page";
import { QueryBoundary } from "@/components/query-boundary";
import { requireSession } from "@/features/auth/server/session";
import { ExecutionView } from "@/features/executions/components/execution";
import { getQueryClient, HydrateClient, trpc } from "@/trpc/server";

export const metadata: Metadata = { title: "Execution details" };

interface PageProps {
  params: Promise<{ executionId: string }>;
}

const Page = async ({ params }: PageProps) => {
  const { executionId } = await params;
  await requireSession(`/executions/${executionId}`);

  try {
    await getQueryClient().fetchQuery(
      trpc.executions.getOne.queryOptions({ id: executionId }),
    );
  } catch (error) {
    if (error instanceof TRPCError && error.code === "NOT_FOUND") notFound();
  }

  return (
    <DetailPage>
      <HydrateClient>
        <QueryBoundary
          loading={<DetailSkeleton label="Loading execution" />}
          errorMessage="Couldn't load this execution"
        >
          <ExecutionView executionId={executionId} />
        </QueryBoundary>
      </HydrateClient>
    </DetailPage>
  );
};

export default Page;
