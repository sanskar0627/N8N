import type { WeekStats } from "../lib/stats";
import { describeWeek } from "../lib/week-text";
import { Section } from "./section";
import { WeekChart } from "./week-chart";

export const WeekSummary = ({ week }: { week: WeekStats }) => {
  const { headline, detail } = describeWeek(week);

  return (
    <Section
      title="Last 7 days"
      link={{ href: "/executions", label: "See all runs" }}
    >
      <div className="space-y-5 rounded-lg border bg-background p-4 sm:p-5">
        <div className="space-y-0.5">
          <p className="text-xl font-semibold tracking-tight">{headline}</p>
          {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
        </div>
        <WeekChart days={week.days} />
      </div>
    </Section>
  );
};
