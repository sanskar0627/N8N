import { TRPCError } from "@trpc/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DetailPage, DetailSkeleton } from "@/components/detail-page";
import { QueryBoundary } from "@/components/query-boundary";
import { requireSession } from "@/features/auth/server/session";
import { CredentialView } from "@/features/credentials/components/credential-view";
import { getQueryClient, HydrateClient, trpc } from "@/trpc/server";

export const metadata: Metadata = { title: "Edit credential" };

interface PageProps {
  params: Promise<{ credentialId: string }>;
}

const Page = async ({ params }: PageProps) => {
  const { credentialId } = await params;
  await requireSession(`/credentials/${credentialId}`);

  try {
    await getQueryClient().fetchQuery(
      trpc.credentials.getOne.queryOptions({ id: credentialId }),
    );
  } catch (error) {
    if (error instanceof TRPCError && error.code === "NOT_FOUND") notFound();
  }

  return (
    <DetailPage>
      <HydrateClient>
        <QueryBoundary
          loading={<DetailSkeleton label="Loading credential" />}
          errorMessage="Couldn't load this credential"
        >
          <CredentialView credentialId={credentialId} />
        </QueryBoundary>
      </HydrateClient>
    </DetailPage>
  );
};

export default Page;
