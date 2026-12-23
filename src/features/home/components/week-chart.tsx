import { cn } from "@/lib/utils";
import type { DayStats } from "../lib/stats";

const getTotal = ({ succeeded, failed, running }: DayStats) =>
  succeeded + failed + running;

const describeDay = ({ succeeded, failed, running }: DayStats) =>
  [
    `${succeeded} succeeded`,
    `${failed} failed`,
    ...(running > 0 ? [`${running} running`] : []),
  ].join(", ");

const Bar = ({ value, className }: { value: number; className: string }) =>
  value > 0 ? (
    <span
      className={cn("block min-h-[3px] w-full rounded-[2px]", className)}
      style={{ flex: `${value} 1 0` }}
    />
  ) : null;

const LegendItem = ({ color, label }: { color: string; label: string }) => (
  <span className="flex items-center gap-1.5">
    <span className={cn("size-2 rounded-[2px]", color)} />
    {label}
  </span>
);

export const WeekChart = ({ days }: { days: DayStats[] }) => {
  const max = Math.max(...days.map(getTotal), 1);
  const hasRunning = days.some(({ running }) => running > 0);

  return (
    <figure className="min-w-0 space-y-3">
      <div className="sr-only">
        <table>
          <caption>Runs per day</caption>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">{day.fullLabel}</th>
                <td>{describeDay(day)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>Runs per day</span>
        <span aria-hidden className="flex gap-3">
          <LegendItem color="bg-[#4a74c4]" label="Succeeded" />
          <LegendItem color="bg-red-600" label="Failed" />
          {hasRunning && <LegendItem color="bg-sky-300" label="Running" />}
        </span>
      </figcaption>
      <div aria-hidden className="flex gap-1 sm:gap-2">
        {days.map((day, index) => {
          const total = getTotal(day);
          return (
            <div
              key={day.date}
              className="group/day relative flex min-w-0 flex-1 flex-col items-center"
            >
              <div className="flex h-28 w-full flex-col items-center justify-end border-b">
                <span className="pb-1 text-[11px] leading-4 text-muted-foreground tabular-nums">
                  {total > 0 ? total : ""}
                </span>
                <span
                  className="flex w-full max-w-7 flex-col gap-0.5 transition-opacity duration-150 group-hover/day:opacity-80"
                  style={{ height: `${(total / max) * 80}%` }}
                >
                  <Bar value={day.running} className="bg-sky-300" />
                  <Bar value={day.failed} className="bg-red-600" />
                  <Bar value={day.succeeded} className="bg-[#4a74c4]" />
                </span>
              </div>
              <span className="pt-1.5 text-[11px] leading-4 text-muted-foreground">
                {day.label}
              </span>
              <span
                className={cn(
                  "pointer-events-none absolute bottom-full z-10 mb-1 rounded-md border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap opacity-0 shadow-md transition-opacity duration-150 group-hover/day:opacity-100",
                  index < days.length / 2 ? "left-0" : "right-0",
                )}
              >
                <span className="block font-medium">{day.fullLabel}</span>
                <span className="block text-muted-foreground">
                  {describeDay(day)}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </figure>
  );
};
