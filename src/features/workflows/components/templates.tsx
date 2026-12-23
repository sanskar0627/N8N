"use client";

import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { EntityContainer, EntityHeader } from "@/components/entity-components";
import { TEMPLATE_GROUP_IDS, type TemplateSummary } from "../template-groups";
import { TemplateBrowser } from "./template-browser";

const params = {
  search: parseAsString.withDefault("").withOptions({ clearOnDefault: true }),
  for: parseAsStringLiteral(TEMPLATE_GROUP_IDS),
};

export const TemplatesPage = ({
  templates,
}: {
  templates: readonly TemplateSummary[];
}) => {
  const [{ search, for: group }, setParams] = useQueryStates(params);

  return (
    <EntityContainer
      header={
        <EntityHeader
          title="Templates"
          description="Ready-made workflows. Pick one and make it yours"
        />
      }
    >
      <TemplateBrowser
        size="lg"
        templates={templates}
        search={search}
        onSearchChange={(next) => setParams({ search: next })}
        group={group}
        onGroupChange={(next) => setParams({ for: next })}
      />
    </EntityContainer>
  );
};
