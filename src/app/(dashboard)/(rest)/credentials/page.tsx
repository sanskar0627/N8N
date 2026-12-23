import type { Metadata } from "next";
import type { SearchParams } from "nuqs/server";
import { QueryBoundary, QuietBoundary } from "@/components/query-boundary";
import { pathWithSearch } from "@/features/auth/lib/return-path";
import { requireSession } from "@/features/auth/server/session";
import {
  CredentialsContainer,
  CredentialsList,
  CredentialsLoading,
  CredentialsPagination,
} from "@/features/credentials/components/credentials";
import { credentialsParamsLoader } from "@/features/credentials/server/params-loader";
import { prefetchCredentials } from "@/features/credentials/server/prefetch";
import { HydrateClient } from "@/trpc/server";

export const metadata: Metadata = { title: "Credentials" };

interface PageProps {
  searchParams: Promise<SearchParams>;
}

const Page = async ({ searchParams }: PageProps) => {
  await requireSession(pathWithSearch("/credentials", await searchParams));
  const params = await credentialsParamsLoader(searchParams);
  prefetchCredentials(params);

  return (
    <HydrateClient>
      <CredentialsContainer
        pagination={
          <QuietBoundary>
            <CredentialsPagination />
          </QuietBoundary>
        }
      >
        <QueryBoundary
          loading={<CredentialsLoading />}
          errorMessage="Couldn't load your credentials"
        >
          <CredentialsList />
        </QueryBoundary>
      </CredentialsContainer>
    </HydrateClient>
  );
};

export default Page;
