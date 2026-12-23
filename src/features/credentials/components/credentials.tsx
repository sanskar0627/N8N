"use client";

import { KeyIcon } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type React from "react";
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
import { CREDENTIAL_CONFIG } from "@/features/credentials/config";
import {
  useRemoveCredential,
  useSuspenseCredentials,
} from "@/features/credentials/hooks/use-credentials";
import { useCredentialsParams } from "@/features/credentials/hooks/use-credentials-params";
import type { PublicCredential } from "@/features/credentials/types";
import { useEntitySearch } from "@/hooks/use-entity-search";
import { usePageCorrection } from "@/hooks/use-page-correction";

export const CredentialsSearch = () => {
  const [params, setParams] = useCredentialsParams();
  const { searchValue, onSearchChange } = useEntitySearch({
    params,
    setParams,
  });

  return (
    <EntitySearch
      value={searchValue}
      onChange={onSearchChange}
      placeholder="Search credentials"
    />
  );
};

export const CredentialsList = () => {
  const { data, isStale } = useSuspenseCredentials();
  const [params, setParams] = useCredentialsParams();
  usePageCorrection(data, (page) => setParams({ page }));

  return (
    <EntityList
      items={data.items}
      isStale={isStale}
      getKey={(credential) => credential.id}
      renderItem={(credential) => <CredentialItem data={credential} />}
      emptyView={
        data.totalCount > 0 ? (
          <CredentialsLoading />
        ) : params.search ? (
          <NoResultsView
            title={`No credentials match "${params.search}"`}
            onClear={() => setParams({ search: "", page: 1 })}
          />
        ) : (
          <CredentialsEmpty />
        )
      }
    />
  );
};

export const CredentialsHeader = () => (
  <EntityHeader
    title="Credentials"
    description="Keys and links your steps use to reach other services"
  />
);

export const CredentialsPagination = () => {
  const { data, isStale } = useSuspenseCredentials();
  const [, setParams] = useCredentialsParams();

  return (
    <EntityPagination
      disabled={isStale}
      totalPages={data.totalPages}
      totalCount={data.totalCount}
      noun="credential"
      page={data.page}
      onPageChange={(page) => setParams({ page }, { history: "push" })}
    />
  );
};

export const CredentialsLoading = () => (
  <EntityListSkeleton label="Loading credentials" />
);

export const CredentialsEmpty = () => {
  const router = useRouter();
  return (
    <EmptyView
      onNew={() => router.push("/credentials/new")}
      icon={<KeyIcon className="size-6" />}
      title="No credentials yet"
      actionLabel="Add your first credential"
      message="A credential lets your steps use Gemini, Slack and other services. Add it once and use it in any workflow."
    />
  );
};

const CredentialItem = ({ data }: { data: PublicCredential }) => {
  const removeCredential = useRemoveCredential();
  const config = CREDENTIAL_CONFIG[data.type];

  return (
    <EntityItem
      href={`/credentials/${data.id}`}
      title={data.name}
      subtitle={
        <>
          {config.label} · Updated <RelativeTime value={data.updatedAt} />
        </>
      }
      image={
        <Image
          src={config.icon}
          alt=""
          width={18}
          height={18}
          className="size-[18px] object-contain"
        />
      }
      onRemove={() => removeCredential.mutateAsync({ id: data.id })}
      removeDescription="You'll need the key again if you want to add it back. This can't be undone."
      isRemoving={removeCredential.isPending || removeCredential.isSuccess}
    />
  );
};

export const CredentialsContainer = ({
  children,
  pagination,
}: {
  children: React.ReactNode;
  pagination: React.ReactNode;
}) => (
  <EntityContainer
    header={<CredentialsHeader />}
    search={<CredentialsSearch />}
    action={
      <EntityCreateButton label="New credential" href="/credentials/new" />
    }
    pagination={pagination}
  >
    {children}
  </EntityContainer>
);
