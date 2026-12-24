import { getNodeDefinition } from "@/features/editor/lib/node-definitions";
import type { NodeType } from "@/generated/prisma/enums";
import { AI_INTEGRATIONS } from "./ai";
import { APP_INTEGRATIONS } from "./apps";
import { BUILTIN_INTEGRATIONS } from "./builtin";
import type { IntegrationContent, IntegrationKind } from "./types";

export const integrations: IntegrationContent[] = [
  ...APP_INTEGRATIONS,
  ...AI_INTEGRATIONS,
  ...BUILTIN_INTEGRATIONS,
];

export const INTEGRATION_GROUPS: Array<{
  kind: IntegrationKind;
  title: string;
}> = [
  { kind: "apps", title: "Apps" },
  { kind: "ai", title: "AI providers" },
  { kind: "builtin", title: "Built-in steps for everything else" },
];

export const findIntegration = (slug: string) =>
  integrations.find((integration) => integration.slug === slug);

export const getIntegrationPath = (slug: string) => `/integrations/${slug}`;

export const findIntegrationForType = (type: NodeType) =>
  integrations.find(({ types }) => types.includes(type));

export const getIntegrationIcons = ({ types }: IntegrationContent) => [
  ...new Set(
    types.flatMap((type) => {
      const icon = getNodeDefinition(type)?.icon;
      return icon ? [icon === "github" ? "/logos/github.svg" : icon] : [];
    }),
  ),
];

export const getRelatedIntegrations = ({ related }: IntegrationContent) =>
  related.flatMap((slug) => findIntegration(slug) ?? []);
