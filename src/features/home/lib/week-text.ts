import { formatExecutionDuration } from "@/features/executions/lib/format-execution";
import type { WeekStats } from "./stats";

const count = (value: number, noun: string) =>
  `${value.toLocaleString("en-US")} ${noun}${value === 1 ? "" : "s"}`;

export const describeWeek = ({
  total,
  succeeded,
  failed,
  averageMs,
}: Pick<WeekStats, "total" | "succeeded" | "failed" | "averageMs">) => {
  const headline = [
    count(total, "run"),
    failed > 0
      ? `${failed.toLocaleString("en-US")} failed`
      : succeeded === 0
        ? null
        : succeeded === 1
          ? "and it worked"
          : "and all of them worked",
  ]
    .filter(Boolean)
    .join(", ");
  const detail =
    averageMs === null
      ? null
      : `A run takes ${formatExecutionDuration(new Date(0), new Date(Math.round(averageMs)))} on average.`;
  return { headline, detail };
};
