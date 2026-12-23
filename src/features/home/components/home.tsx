import {
  CalendarClockIcon,
  CheckCircle2Icon,
  CirclePauseIcon,
  WorkflowIcon,
  WrenchIcon,
  XCircleIcon,
} from "lucide-react";
import { EntityContainer, EntityHeader } from "@/components/entity-components";
import { RelativeTime } from "@/components/relative-time";
import { NodeIcon } from "@/features/editor/components/node-icon";
import {
  getNodeDefinition,
  isTriggerType,
} from "@/features/editor/lib/node-definitions";
import { ExecutionStatusIcon } from "@/features/executions/components/execution-status";
import { formatRun } from "@/features/triggers/components/schedule-trigger/describe";
import { WorkflowsCreateButton } from "@/features/workflows/components/create-button";
import { TemplateCards } from "@/features/workflows/components/template-browser";
import type { TemplateSummary } from "@/features/workflows/template-groups";
import type { ExecutionStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import type { AttentionItem } from "../lib/attention";
import { getGreeting } from "../lib/greeting";
import type { HomeOverview } from "../server/overview";
import { GettingStarted } from "./getting-started";
import { KeepFresh } from "./keep-fresh";
import { RowLink, Rows, Section } from "./section";
import { WeekSummary } from "./week-summary";

const ATTENTION_ICONS = {
  failed: <XCircleIcon aria-hidden className="size-4 text-red-600" />,
  paused: <CirclePauseIcon aria-hidden className="size-4 text-amber-600" />,
  setup: <WrenchIcon aria-hidden className="size-4 text-amber-600" />,
  off: <CirclePauseIcon aria-hidden className="size-4" />,
} satisfies Record<AttentionItem["kind"], React.ReactNode>;

const RUN_TEXT: Record<ExecutionStatus, string> = {
  RUNNING: "Running, started",
  SUCCESS: "Succeeded",
  FAILED: "Failed",
};

const Quiet = ({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) => (
  <p className="flex items-center gap-2.5 rounded-lg border border-dashed px-4 py-4 text-sm text-muted-foreground">
    {icon}
    <span>{children}</span>
  </p>
);

const Attention = ({
  attention: { items, moreCount },
}: Pick<HomeOverview, "attention">) => (
  <Section title="Needs attention">
    {items.length === 0 ? (
      <Quiet
        icon={
          <CheckCircle2Icon
            aria-hidden
            className="size-4 shrink-0 text-emerald-600"
          />
        }
      >
        All good. Nothing to fix.
      </Quiet>
    ) : (
      <Rows>
        {items.map((item) => (
          <li key={item.id}>
            <RowLink
              href={item.href}
              icon={ATTENTION_ICONS[item.kind]}
              title={item.workflowName}
            >
              {item.at && (
                <>
                  Failed <RelativeTime value={item.at} />
                  {" · "}
                </>
              )}
              <span title={item.text}>{item.text}</span>
            </RowLink>
          </li>
        ))}
        {moreCount > 0 && (
          <li className="px-4 py-2.5 text-xs text-muted-foreground">
            And {moreCount} more
          </li>
        )}
      </Rows>
    )}
  </Section>
);

const Upcoming = ({
  upcoming,
  now,
  timeZone,
}: Pick<HomeOverview, "upcoming" | "now"> & { timeZone: string }) => (
  <Section title="Coming up">
    {upcoming.length === 0 ? (
      <Quiet
        icon={<CalendarClockIcon aria-hidden className="size-4 shrink-0" />}
      >
        No schedules are on. Start a workflow with a Schedule step and it runs
        by itself.
      </Quiet>
    ) : (
      <Rows>
        {upcoming.map(({ nodeId, workflowId, workflowName, rule, at }) => (
          <li key={nodeId}>
            <RowLink
              href={`/workflows/${workflowId}`}
              icon={<CalendarClockIcon aria-hidden className="size-4" />}
              title={workflowName}
            >
              <span className="text-foreground">
                {formatRun(at, timeZone, now)}
              </span>
              {" · "}
              {rule}
            </RowLink>
          </li>
        ))}
      </Rows>
    )}
  </Section>
);

const Recent = ({ recent }: Pick<HomeOverview, "recent">) => (
  <Section
    title="Recent workflows"
    link={{ href: "/workflows", label: "See all" }}
  >
    <Rows>
      {recent.map(({ id, name, stepTypes, lastRun, updatedAt }) => {
        const trigger = getNodeDefinition(stepTypes.find(isTriggerType));
        return (
          <li key={id}>
            <RowLink
              href={`/workflows/${id}`}
              icon={
                trigger ? (
                  <NodeIcon icon={trigger.icon} size={16} />
                ) : (
                  <WorkflowIcon aria-hidden className="size-4" />
                )
              }
              title={name}
              end={
                lastRun && (
                  <ExecutionStatusIcon
                    status={lastRun.status}
                    className="shrink-0"
                  />
                )
              }
            >
              {lastRun ? (
                <>
                  {RUN_TEXT[lastRun.status]}{" "}
                  <RelativeTime value={lastRun.startedAt} />
                </>
              ) : (
                <>
                  No runs yet · Changed <RelativeTime value={updatedAt} />
                </>
              )}
            </RowLink>
          </li>
        );
      })}
    </Rows>
  </Section>
);

export const Home = ({
  overview,
  firstName,
  timeZone,
  hasSavedTimeZone,
  starters,
  ideas,
}: {
  overview: HomeOverview;
  firstName: string;
  timeZone: string;
  hasSavedTimeZone: boolean;
  starters: readonly TemplateSummary[];
  ideas: readonly TemplateSummary[];
}) => {
  const { now, progress, recent, week, attention, upcoming } = overview;
  const { hasWorkflow, hasRun, hasCredential } = progress;
  const isNew = !hasWorkflow && !hasRun;
  const showSteps = !hasWorkflow || !hasRun || !hasCredential;

  return (
    <EntityContainer
      header={
        <EntityHeader
          title={getGreeting(now, timeZone, firstName)}
          description={
            isNew
              ? "Let's get your first workflow running"
              : "Here is what your workflows have been doing"
          }
        />
      }
      action={isNew ? undefined : <WorkflowsCreateButton />}
    >
      <KeepFresh
        isRunning={recent.some(({ lastRun }) => lastRun?.status === "RUNNING")}
        usedTimeZone={timeZone}
        hasSavedTimeZone={hasSavedTimeZone}
      />
      <div className="space-y-7 pb-6">
        {hasRun && <WeekSummary week={week} />}
        {showSteps && (
          <GettingStarted
            progress={progress}
            latestWorkflowId={recent[0]?.id}
            templates={starters}
          />
        )}
        {hasWorkflow && (
          <div
            className={cn(
              "grid grid-cols-1 gap-7 lg:gap-5",
              hasRun && "lg:grid-cols-2",
            )}
          >
            {hasRun && <Attention attention={attention} />}
            <div className="min-w-0 space-y-7">
              {hasRun && (
                <Upcoming upcoming={upcoming} now={now} timeZone={timeZone} />
              )}
              <Recent recent={recent} />
            </div>
          </div>
        )}
        {hasWorkflow && (
          <Section
            title="Try something new"
            link={{ href: "/templates", label: "See all templates" }}
          >
            <TemplateCards templates={ideas} />
          </Section>
        )}
      </div>
    </EntityContainer>
  );
};
