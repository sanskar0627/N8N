import { NodeIcon } from "@/features/editor/components/node-icon";
import {
  getIntegrationIcons,
  getIntegrationPath,
} from "../integrations/library";
import type { IntegrationContent } from "../integrations/types";
import { PublicLink } from "./public-link";

export const IntegrationIcons = ({
  integration,
}: {
  integration: IntegrationContent;
}) => (
  <span aria-hidden="true" className="flex flex-wrap gap-1">
    {getIntegrationIcons(integration).map((icon) => (
      <span
        key={icon}
        className="flex size-9 items-center justify-center rounded-md border bg-card"
      >
        <NodeIcon icon={icon} size={19} />
      </span>
    ))}
  </span>
);

export const IntegrationGrid = ({
  integrations,
}: {
  integrations: readonly IntegrationContent[];
}) => (
  <ul className="grid gap-3 sm:grid-cols-2">
    {integrations.map((integration) => (
      <li key={integration.slug}>
        <PublicLink
          href={getIntegrationPath(integration.slug)}
          className="flex h-full flex-col gap-3 rounded-lg border bg-background p-4 transition-colors duration-150 hover:border-primary/50 hover:bg-muted/40"
        >
          <IntegrationIcons integration={integration} />
          <span className="space-y-1">
            <span className="block text-sm font-medium">
              {integration.name}
            </span>
            <span className="block text-sm text-muted-foreground">
              {integration.title}
            </span>
          </span>
        </PublicLink>
      </li>
    ))}
  </ul>
);
