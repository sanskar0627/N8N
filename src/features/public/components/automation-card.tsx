import { NodeIcon } from "@/features/editor/components/node-icon";
import { getTemplateIcons } from "@/features/workflows/templates";
import { type Automation, getAutomationPath } from "../automations/library";
import { PublicLink } from "./public-link";

const MAX_ICONS = 5;

export const AutomationCard = ({ automation }: { automation: Automation }) => {
  const icons = [
    ...new Map(
      getTemplateIcons(automation.template).map((entry) => [entry.icon, entry]),
    ).values(),
  ].slice(0, MAX_ICONS);

  return (
    <PublicLink
      href={getAutomationPath(automation.slug)}
      className="flex h-full flex-col gap-3 rounded-lg border bg-background p-4 transition-colors duration-150 hover:border-primary/50 hover:bg-muted/40"
    >
      <span aria-hidden="true" className="flex gap-1">
        {icons.map(({ id, icon }) => (
          <span
            key={id}
            className="flex size-8 items-center justify-center rounded-md border bg-card"
          >
            <NodeIcon icon={icon} size={17} />
          </span>
        ))}
      </span>
      <span className="space-y-1">
        <span className="block text-sm font-medium">{automation.title}</span>
        <span className="block text-sm text-muted-foreground">
          {automation.template.benefit}
        </span>
      </span>
    </PublicLink>
  );
};

export const AutomationGrid = ({
  automations,
}: {
  automations: readonly Automation[];
}) => (
  <ul className="grid gap-3 sm:grid-cols-2">
    {automations.map((automation) => (
      <li key={automation.slug}>
        <AutomationCard automation={automation} />
      </li>
    ))}
  </ul>
);
