import type { Node } from "@xyflow/react";
import { getSetupTasks } from "@/features/editor/lib/setup-guide";
import { readFeedCheck } from "@/features/triggers/components/rss-trigger/config";
import { readSchedule } from "@/features/triggers/components/schedule-trigger/schema";
import { isTimedTrigger } from "@/features/triggers/lib/timed-triggers";
import { NodeType } from "@/generated/prisma/enums";

export const ATTENTION_LIMIT = 5;

export type AttentionItem = {
  id: string;
  kind: "failed" | "paused" | "setup" | "off";
  workflowName: string;
  text: string;
  href: string;
  at?: Date;
};

export type FailedRun = {
  executionId: string;
  workflowId: string;
  workflowName: string;
  startedAt: Date;
  error: string | null;
};

export type WorkflowSteps = {
  id: string;
  name: string;
  nodes: Array<Pick<Node, "id" | "type" | "data" | "position">>;
};

export const describeSetup = (nodes: WorkflowSteps["nodes"]) => {
  const tasks = getSetupTasks(nodes);
  if (tasks.length === 0) return null;
  const [{ label, action }] = tasks;
  return tasks.length === 1
    ? `${label}: ${action}`
    : `${tasks.length} steps to finish, first ${label}: ${action}`;
};

const isScheduleOff = (nodes: WorkflowSteps["nodes"]) =>
  nodes.some(
    ({ type, data }) =>
      isTimedTrigger(type) && readSchedule(data.schedule)?.active === false,
  );

const findFeedProblem = (nodes: WorkflowSteps["nodes"]) => {
  for (const { type, data } of nodes) {
    if (type !== NodeType.RSS_TRIGGER) continue;
    const problem = readFeedCheck(data.feedCheck)?.problem;
    if (problem && readSchedule(data.schedule)?.active) return problem;
  }
  return null;
};

export const getAttentionItems = ({
  failedRuns,
  workflows,
  pausedWorkflowIds,
}: {
  failedRuns: readonly FailedRun[];
  workflows: readonly WorkflowSteps[];
  pausedWorkflowIds: ReadonlySet<string>;
}) => {
  const failed = failedRuns.map(
    (run): AttentionItem => ({
      id: run.workflowId,
      kind: "failed",
      workflowName: run.workflowName,
      text: run.error?.trim() || "The last run failed",
      href: `/executions/${run.executionId}`,
      at: run.startedAt,
    }),
  );
  const seen = new Set(failed.map(({ id }) => id));
  const found: Record<"paused" | "setup" | "off", AttentionItem[]> = {
    paused: [],
    setup: [],
    off: [],
  };

  for (const { id, name, nodes } of workflows) {
    if (seen.has(id)) continue;
    const item = { id, workflowName: name, href: `/workflows/${id}` };
    const setup = findFeedProblem(nodes) ?? describeSetup(nodes);
    if (pausedWorkflowIds.has(id)) {
      found.paused.push({
        ...item,
        kind: "paused",
        text: "Schedule paused, over the free plan limit",
      });
    } else if (setup) {
      found.setup.push({ ...item, kind: "setup", text: setup });
    } else if (isScheduleOff(nodes)) {
      found.off.push({
        ...item,
        kind: "off",
        text: "Its schedule is turned off",
      });
    }
  }

  const items = [...failed, ...found.paused, ...found.setup, ...found.off];
  return {
    items: items.slice(0, ATTENTION_LIMIT),
    moreCount: Math.max(0, items.length - ATTENTION_LIMIT),
  };
};
