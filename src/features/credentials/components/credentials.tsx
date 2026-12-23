"use client";

import type React from "react";
import {
  EntityContainer,
  EntityHeader,
  EntitySearch,
  NoResultsView,
} from "@/components/entity-components";
import { Skeleton } from "@/components/ui/skeleton";
import { NodeIcon } from "@/features/editor/components/node-icon";
import { getNodeDefinition } from "@/features/editor/lib/node-definitions";
import { useEntitySearch } from "@/hooks/use-entity-search";
import { cn } from "@/lib/utils";
import { useConnectionChecks } from "../hooks/use-connection-checks";
import { useCredentialOverview } from "../hooks/use-credentials";
import { useCredentialsParams } from "../hooks/use-credentials-params";
import {
  CREDENTIAL_SERVICE_GROUPS,
  findServices,
  type KeylessService,
} from "../services";
import { useWarmCredentialDialogs } from "./lazy-dialogs";
import { ServiceCard } from "./service-card";

const GALLERY_GRID = "grid gap-x-3 gap-y-6 pb-4 @4xl:grid-cols-3";

const CARD_COLUMNS =
  "@xl:grid-cols-2 @4xl:grid-cols-3 @max-4xl:*:last:odd:col-span-full";

const getSectionSpan = (serviceCount: number) =>
  serviceCount > 1 ? "@4xl:col-span-full" : undefined;

const Section = ({
  title,
  description,
  className,
  children,
}: {
  title: string;
  description?: string;
  className?: string;
  children: React.ReactNode;
}) => (
  <section
    aria-label={title}
    className={cn("flex flex-col gap-2.5", className)}
  >
    <h2 className="text-sm font-medium text-muted-foreground">
      {title}
      {description && <span className="font-normal"> · {description}</span>}
    </h2>
    {children}
  </section>
);

const KeylessServices = ({ services }: { services: KeylessService[] }) => (
  <ul className="grid gap-x-4 rounded-lg border border-dashed px-4 py-2 @sm:grid-cols-2 @xl:grid-cols-3">
    {services.map(({ type, name, benefit }) => (
      <li key={type} className="flex items-center gap-3 py-1">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-card">
          <NodeIcon icon={getNodeDefinition(type)?.icon ?? "globe"} size={16} />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm leading-5 font-medium">{name}</h3>
          <p className="text-xs text-muted-foreground">{benefit}</p>
        </div>
      </li>
    ))}
  </ul>
);

export const CredentialsSearch = () => {
  const [params, setParams] = useCredentialsParams();
  const { searchValue, onSearchChange } = useEntitySearch({
    params,
    setParams: ({ search }) => setParams({ search }),
  });

  return (
    <EntitySearch
      value={searchValue}
      onChange={onSearchChange}
      placeholder="Search by name"
    />
  );
};

export const CredentialsGallery = () => {
  const { credentials, hasMore } = useCredentialOverview();
  const [{ search }, setParams] = useCredentialsParams();
  const { checks, runCheck } = useConnectionChecks();
  useWarmCredentialDialogs();
  const { groups, keyless } = findServices(credentials, search);
  const resultCount =
    keyless.length + groups.flatMap(({ services }) => services).length;

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {search &&
          `${resultCount} ${resultCount === 1 ? "service matches" : "services match"} your search`}
      </p>
      {resultCount === 0 ? (
        <NoResultsView
          title={`Nothing matches "${search}"`}
          onClear={() => setParams({ search: "" })}
        />
      ) : (
        <div className={GALLERY_GRID}>
          {groups.map(({ title, services }) => (
            <Section
              key={title}
              title={title}
              className={getSectionSpan(services.length)}
            >
              <ul
                className={cn(
                  "grid flex-1 gap-3",
                  services.length > 1 && CARD_COLUMNS,
                )}
              >
                {services.map((service) => (
                  <li key={service.type} className="min-w-0">
                    <ServiceCard
                      service={service}
                      checks={checks}
                      onTest={runCheck}
                    />
                  </li>
                ))}
              </ul>
            </Section>
          ))}
          {keyless.length > 0 && (
            <Section
              title="Works without a credential"
              description="add these inside a workflow"
              className="@4xl:col-span-2"
            >
              <KeylessServices services={keyless} />
            </Section>
          )}
          {hasMore && (
            <p className="text-sm text-muted-foreground @4xl:col-span-full">
              Showing your {credentials.length} most recently updated
              credentials.
            </p>
          )}
        </div>
      )}
    </>
  );
};

export const CredentialsLoading = () => (
  <div aria-busy="true" aria-live="polite" className={GALLERY_GRID}>
    <span className="sr-only">Loading credentials</span>
    {CREDENTIAL_SERVICE_GROUPS.map(({ title, services }) => (
      <div
        key={title}
        className={cn("space-y-2.5", getSectionSpan(services.length))}
      >
        <Skeleton className="h-5 w-20" />
        <div className={cn("grid gap-3", services.length > 1 && CARD_COLUMNS)}>
          {services.map(({ type }) => (
            <Skeleton key={type} className="h-27 rounded-lg" />
          ))}
        </div>
      </div>
    ))}
  </div>
);

const CredentialsHeader = () => (
  <EntityHeader
    title="Credentials"
    description="Connect a service once, then use it in any workflow"
  />
);

export const CredentialsContainer = ({
  search,
  children,
}: {
  search: React.ReactNode;
  children: React.ReactNode;
}) => (
  <EntityContainer header={<CredentialsHeader />} search={search}>
    <div className="@container flex flex-1 flex-col">{children}</div>
  </EntityContainer>
);
