import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { asRecord } from "@/features/executions/lib/record";
import { isWatching } from "@/features/triggers/components/workflow-failed-trigger/config";
import { isLoop } from "@/features/triggers/lib/loop-guard";
import { getAppUrl } from "@/features/triggers/lib/public-address";
import { createRateLimiter } from "@/features/triggers/lib/rate-limit";
import { recordReceivedEvent } from "@/features/triggers/lib/received-event";
import { ExecutionStatus, NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";

const FAILURE_EVENT_PREFIX = "failure-";
const ALERTS_PER_MINUTE = 30;
const allowAlert = createRateLimiter(ALERTS_PER_MINUTE);

export type RunFailure = {
  executionId: string;
  step?: string;
  hops?: number;
};

export const getFailureEventId = (executionId: string, nodeId: string) =>
  `${FAILURE_EVENT_PREFIX}${executionId}-${nodeId}`;

export const isFailureRun = (eventId: string) =>
  eventId.startsWith(FAILURE_EVENT_PREFIX);

export const buildFailureData = ({
  workflowName,
  error,
  step,
  executionId,
  time,
}: {
  workflowName: string;
  error: string;
  step: string;
  executionId: string;
  time: Date;
}) => ({
  failure: {
    workflowName,
    error,
    step,
    runUrl: getAppUrl(`/executions/${executionId}`),
    time: `${time.toISOString().slice(0, 16).replace("T", " ")} UTC`,
  },
});

export const alertAboutFailure = async ({
  executionId,
  step = "",
  hops = 0,
}: RunFailure) => {
  if (isLoop(hops + 1)) return 0;
  const execution = await prisma.execution.findUnique({
    where: { id: executionId },
    select: {
      status: true,
      error: true,
      completedAt: true,
      inngestEventId: true,
      workflowId: true,
      workflow: { select: { name: true, userId: true } },
    },
  });
  if (
    execution?.status !== ExecutionStatus.FAILED ||
    isFailureRun(execution.inngestEventId)
  ) {
    return 0;
  }

  const triggers = await prisma.node.findMany({
    where: {
      type: NodeType.WORKFLOW_FAILED_TRIGGER,
      workflowId: { not: execution.workflowId },
      workflow: { userId: execution.workflow.userId },
    },
    select: { id: true, workflowId: true, data: true },
  });
  const watching = triggers.filter(({ data }) =>
    isWatching(asRecord(data).workflowIds, execution.workflowId),
  );
  if (watching.length === 0) return 0;

  const data = buildFailureData({
    workflowName: execution.workflow.name,
    error: execution.error ?? "",
    step,
    executionId,
    time: execution.completedAt ?? new Date(),
  });
  const { startTriggeredWorkflow } = await import(
    "@/features/executions/lib/start-workflow"
  );
  const runs = watching.map(async ({ id, workflowId }) => {
    if (!allowAlert(id).allowed) {
      console.warn(`[failure alerts] too many failures, skipped one for ${id}`);
      return 0;
    }
    try {
      const { duplicate, run } = await startTriggeredWorkflow(workflowId, {
        initialData: data,
        eventId: getFailureEventId(executionId, id),
        startNodeId: id,
        hops: hops + 1,
      });
      if (duplicate) return 0;
      await recordReceivedEvent({ workflowId, nodeId: id, data });
      await run();
      return 1;
    } catch (error) {
      console.error(
        `[failure alerts] could not start ${workflowId}:`,
        toUserErrorMessage(error),
      );
      return 0;
    }
  });
  return (await Promise.all(runs)).filter(Boolean).length;
};
