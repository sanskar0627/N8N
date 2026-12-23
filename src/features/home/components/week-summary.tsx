import type { ReactNode } from "react";
import { formatExecutionDuration } from "@/features/executions/lib/format-execution";
import { cn } from "@/lib/utils";
import type { WeekStats } from "../lib/stats";
import { Section } from "./section";
import { WeekChart } from "./week-chart";

const Stat = ({
  label,
  isBad,
  children,
}: {
  label: string;
  isBad?: boolean;
  children: ReactNode;
}) => (
  <div className="min-w-0">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd
      className={cn(
        "mt-1 text-2xl leading-8 font-semibold tracking-tight",
        isBad && "text-red-700",
      )}
    >
      {children}
    </dd>
  </div>
);

const NOTHING = (
  <>
    <span aria-hidden className="text-muted-foreground">
      –
    </span>
    <span className="sr-only">Not known yet</span>
  </>
);

export const WeekSummary = ({ week }: { week: WeekStats }) => (
  <Section
    title="Last 7 days"
    link={{ href: "/executions", label: "See all runs" }}
  >
    <div className="grid gap-6 rounded-lg border bg-background p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-10">
      <dl className="grid grid-cols-2 content-center gap-x-6 gap-y-5 sm:max-lg:grid-cols-4">
        <Stat label="Runs">{week.total.toLocaleString("en-US")}</Stat>
        <Stat label="Success rate">
          {week.successRate === null ? NOTHING : `${week.successRate}%`}
        </Stat>
        <Stat label="Failed" isBad={week.failed > 0}>
          {week.failed.toLocaleString("en-US")}
        </Stat>
        <Stat label="Average time">
          {week.averageMs === null
            ? NOTHING
            : formatExecutionDuration(
                new Date(0),
                new Date(Math.round(week.averageMs)),
              )}
        </Stat>
      </dl>
      <WeekChart days={week.days} />
    </div>
  </Section>
);
