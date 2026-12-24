import {
  CalendarClockIcon,
  CirclePauseIcon,
  NetworkIcon,
  WrenchIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { EntityContainer, EntityHeader } from "@/components/entity-components";
import { RelativeTime } from "@/components/relative-time";
import { Button } from "@/components/ui/button";
import { formatRun } from "@/features/triggers/components/schedule-trigger/describe";
import { WorkflowsCreateButton } from "@/features/workflows/components/create-button";
import { TemplateCards } from "@/features/workflows/components/template-browser";
import type { TemplateSummary } from "@/features/workflows/template-groups";
import type { AttentionItem } from "../lib/attention";
import type { ExampleBoard } from "../lib/board-layout";
import { getGreeting } from "../lib/greeting";
import type { HomeOverview } from "../server/overview";
import { ExampleBoards } from "./example-board";
import { KeepFresh } from "./keep-fresh";
import { LiveBoard } from "./live-board";
import { ProOffer } from "./pro-offer";
import { RowLink, Rows, Section } from "./section";
import { Services } from "./services";
import { WeekSummary } from "./week-summary";

const ATTENTION_ICONS = {
  failed: <XCircleIcon aria-hidden className="size-4 text-red-600" />,
  paused: <CirclePauseIcon aria-hidden className="size-4 text-amber-600" />,
  setup: <WrenchIcon aria-hidden className="size-4 text-amber-600" />,
  off: <CirclePauseIcon aria-hidden className="size-4" />,
} satisfies Record<AttentionItem["kind"], React.ReactNode>;

const Attention = ({
  attention: { items, moreCount },
}: Pick<HomeOverview, "attention">) => (
  <Section title="Needs attention">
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
                {": "}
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
  </Section>
);

const Upcoming = ({
  upcoming,
  now,
  timeZone,
}: Pick<HomeOverview, "upcoming" | "now"> & { timeZone: string }) => (
  <Section title="Coming up" className="flex flex-col">
    {upcoming.length === 0 ? (
      <div className="flex flex-1 flex-col items-start justify-center gap-4 rounded-lg border bg-background p-4 sm:p-5">
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10">
          <CalendarClockIcon aria-hidden className="size-5.5 text-primary" />
        </span>
        <div className="space-y-1">
          <h3 className="font-medium">Let one run by itself</h3>
          <p className="text-sm text-muted-foreground">
            Pick a time, like every morning at 8, and M9M does the rest. Your
            next runs will show up here.
          </p>
        </div>
        <Button size="sm" variant="outline" asChild>
          <Link href="/templates?for=schedule">See scheduled templates</Link>
        </Button>
      </div>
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

export const Home = ({
  overview,
  firstName,
  timeZone,
  hasSavedTimeZone,
  examples,
  ideas,
}: {
  overview: HomeOverview;
  firstName: string;
  timeZone: string;
  hasSavedTimeZone: boolean;
  examples: readonly ExampleBoard[];
  ideas: readonly TemplateSummary[];
}) => {
  const { now, progress, boards, shownBoardId, week, attention, upcoming } =
    overview;
  const isNew = boards.length === 0;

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
      action={
        <>
          <Button variant="outline" size="sm" asChild>
            <Link href="/architecture" prefetch={false}>
              <NetworkIcon aria-hidden />
              See the architecture
            </Link>
          </Button>
          {!isNew && <WorkflowsCreateButton />}
        </>
      }
    >
      <KeepFresh
        isRunning={boards.some(({ run }) => run?.status === "RUNNING")}
        usedTimeZone={timeZone}
        hasSavedTimeZone={hasSavedTimeZone}
      />
      <div className="space-y-8 pb-8">
        {overview.canTryPro && <ProOffer />}
        {isNew ? (
          <ExampleBoards examples={examples} />
        ) : (
          <LiveBoard boards={boards} defaultId={shownBoardId} />
        )}
        {attention.items.length > 0 && <Attention attention={attention} />}
        {progress.hasRun && (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-5">
            <WeekSummary week={week} />
            <Upcoming upcoming={upcoming} now={now} timeZone={timeZone} />
          </div>
        )}
        <Services connectedTypes={overview.connectedTypes} />
        <Section
          title={isNew ? "More ideas" : "Try something new"}
          link={{ href: "/templates", label: "See all templates" }}
        >
          <TemplateCards templates={ideas} />
        </Section>
      </div>
    </EntityContainer>
  );
};
