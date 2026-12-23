import { lowerFirst } from "@/features/editor/lib/node-catalog";
import { describeRule } from "@/features/triggers/components/schedule-trigger/describe";
import {
  readSchedule,
  toCron,
} from "@/features/triggers/components/schedule-trigger/schema";
import { getNextRun } from "@/features/triggers/lib/next-run";

const UPCOMING_LIMIT = 4;

export type ScheduleRow = {
  nodeId: string;
  workflowId: string;
  workflowName: string;
  schedule: unknown;
  isFeed: boolean;
};

export type UpcomingRun = {
  nodeId: string;
  workflowId: string;
  workflowName: string;
  rule: string;
  at: number;
  isFeed: boolean;
};

export const getUpcomingRuns = (
  rows: readonly ScheduleRow[],
  now: number,
): UpcomingRun[] =>
  rows
    .flatMap(({ nodeId, workflowId, workflowName, schedule, isFeed }) => {
      const saved = readSchedule(schedule);
      if (!saved?.active) return [];
      const at = getNextRun(toCron(saved.rule), saved.timezone, now);
      return at === null
        ? []
        : [
            {
              nodeId,
              workflowId,
              workflowName,
              rule: isFeed
                ? `Checks its feed ${lowerFirst(describeRule(saved.rule))}`
                : describeRule(saved.rule),
              at,
              isFeed,
            },
          ];
    })
    .sort((a, b) => Number(a.isFeed) - Number(b.isFeed) || a.at - b.at)
    .slice(0, UPCOMING_LIMIT)
    .sort((a, b) => a.at - b.at);
