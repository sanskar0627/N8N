import { createId } from "@paralleldrive/cuid2";
import { NonRetriableError } from "inngest";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import {
  activeRuns,
  claimExecution,
  finishExecution,
  MAX_RUN_MS,
} from "@/features/executions/lib/execution-store";
import {
  loadWorkflowGraph,
  type WorkflowGraph,
} from "@/features/executions/lib/load-graph";
import {
  openRunData,
  TOO_MUCH_DATA_MESSAGE,
} from "@/features/executions/lib/run-data";
import { runNode } from "@/features/executions/lib/run-node";
import {
  hasTooManyRuns,
  TOO_MANY_RUNS_MESSAGE,
  withRunSlot,
} from "@/features/executions/lib/run-slots";
import { describeOutcome, runSteps } from "@/features/executions/lib/run-steps";
import {
  publishRunFinished,
  publishRunStarted,
} from "@/features/executions/lib/status-bus";
import { getStepVariable } from "@/features/executions/lib/variable-name";
import { WorkflowValidationError } from "@/features/executions/lib/workflow-error";
import {
  buildExecutionPlan,
  type PlanConnection,
  type PlanNode,
} from "@/features/executions/lib/workflow-plan";
import type { WorkflowContext } from "@/features/executions/types";

export { WorkflowValidationError };

export type StartWorkflowOptions = {
  initialData?: WorkflowContext;
  eventId?: string;
  startNodeId?: string;
  hops?: number;
  nodeTimeoutMs?: number;
};

export type StartedWorkflow = {
  executionId: string;
  duplicate: boolean;
  run: () => Promise<void>;
};

type RunParams = {
  executionId: string;
  workflowId: string;
  userId: string;
  nodes: PlanNode[];
  connections: PlanConnection[];
  options: StartWorkflowOptions;
  hold: (value: unknown) => boolean;
};

const runPlan = async ({
  executionId,
  workflowId,
  userId,
  nodes,
  connections,
  options,
  hold,
}: RunParams) => {
  const deadline = Date.now() + MAX_RUN_MS;
  const { failures, ...outcome } = await runSteps({
    workflowId,
    executionId,
    nodes,
    connections,
    initialData: options.initialData,
    runStep: async (node, context) => {
      if (Date.now() > deadline) {
        throw new NonRetriableError(
          "This run took longer than 30 minutes and was stopped.",
        );
      }
      const result = await runNode({
        node,
        workflowId,
        userId,
        context,
        executionId,
        timeoutMs: options.nodeTimeoutMs,
        hops: options.hops,
      });
      if (!hold(result[getStepVariable(node) ?? ""])) {
        throw new NonRetriableError(TOO_MUCH_DATA_MESSAGE);
      }
      return result;
    },
  });

  const message = await finishExecution(executionId, {
    ...outcome,
    ...describeOutcome(failures),
    hops: options.hops,
  });
  publishRunFinished(
    workflowId,
    executionId,
    failures.length > 0 ? "FAILED" : "SUCCESS",
    message,
  );
};

const refuseRun = async (
  workflowId: string,
  executionId: string,
  hops?: number,
) => {
  const message = await finishExecution(executionId, {
    context: {},
    error: new NonRetriableError(TOO_MUCH_DATA_MESSAGE),
    hops,
  });
  publishRunFinished(workflowId, executionId, "FAILED", message);
};

export const startWorkflowDirect = async (
  workflowId: string,
  graph?: WorkflowGraph,
  options: StartWorkflowOptions = {},
): Promise<StartedWorkflow> => {
  const workflow = graph ?? (await loadWorkflowGraph(workflowId));
  if (!workflow) {
    throw new WorkflowValidationError("Workflow not found.");
  }

  const { connections } = workflow;
  const nodes = buildExecutionPlan(
    workflow.nodes,
    connections,
    options.startNodeId,
  );

  if (hasTooManyRuns(workflow.userId)) {
    throw new WorkflowValidationError(TOO_MANY_RUNS_MESSAGE);
  }

  const { executionId, claimed } = await claimExecution(
    workflowId,
    options.eventId ?? createId(),
  );
  if (!claimed) {
    return { executionId, duplicate: true, run: async () => {} };
  }

  publishRunStarted(workflowId, executionId);

  let running: Promise<void> | undefined;
  const run = () => {
    if (running) {
      return running;
    }

    activeRuns.add(executionId);
    const { hold, release } = openRunData(workflow.userId);
    running = (
      hold(options.initialData)
        ? withRunSlot(workflow.userId, () =>
            runPlan({
              executionId,
              workflowId,
              userId: workflow.userId,
              nodes,
              connections,
              options,
              hold,
            }),
          )
        : refuseRun(workflowId, executionId, options.hops)
    )
      .catch((error) => {
        console.error(
          `[executions] could not record run ${executionId}:`,
          toUserErrorMessage(error),
        );
        publishRunFinished(
          workflowId,
          executionId,
          "FAILED",
          toUserErrorMessage(error),
        );
      })
      .finally(() => {
        release();
        activeRuns.delete(executionId);
      });
    return running;
  };

  return { executionId, duplicate: false, run };
};
