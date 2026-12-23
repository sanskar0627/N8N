import type { Metadata } from "next";
import type { SearchParams } from "nuqs/server";
import { QueryBoundary } from "@/components/query-boundary";
import { pathWithSearch } from "@/features/auth/lib/return-path";
import { requireSession } from "@/features/auth/server/session";
import {
  CredentialsContainer,
  CredentialsGallery,
  CredentialsLoading,
  CredentialsSearch,
} from "@/features/credentials/components/credentials";
import { prefetchCredentials } from "@/features/credentials/server/prefetch";
import { HydrateClient } from "@/trpc/server";

export const metadata: Metadata = { title: "Credentials" };

interface PageProps {
  searchParams: Promise<SearchParams>;
}

const Page = async ({ searchParams }: PageProps) => {
  await requireSession(pathWithSearch("/credentials", await searchParams));
  prefetchCredentials();

  return (
    <HydrateClient>
      <CredentialsContainer search={<CredentialsSearch />}>
        <QueryBoundary
          loading={<CredentialsLoading />}
          errorMessage="Couldn't load your credentials"
        >
          <CredentialsGallery />
        </QueryBoundary>
      </CredentialsContainer>
    </HydrateClient>
  );
};

export default Page;
