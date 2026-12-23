import {
  type StartedWorkflow,
  type StartWorkflowOptions,
  startWorkflowDirect,
} from "@/features/executions/lib/direct-executor";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import {
  claimExecution,
  finishExecution,
} from "@/features/executions/lib/execution-store";
import type { WorkflowGraph } from "@/features/executions/lib/load-graph";
import {
  publishRunFinished,
  publishRunStarted,
} from "@/features/executions/lib/status-bus";
import { WorkflowValidationError } from "@/features/executions/lib/workflow-error";
import { sendWorkflowExecution, shouldUseInngest } from "@/inngest/utils";

export const startWorkflow = async (
  workflowId: string,
  graph?: WorkflowGraph,
  options: StartWorkflowOptions = {},
): Promise<StartedWorkflow> => {
  const started = await startWorkflowDirect(workflowId, graph, options);
  if (started.duplicate || !shouldUseInngest()) {
    return started;
  }

  return {
    ...started,
    run: async () => {
      try {
        await sendWorkflowExecution({
          workflowId,
          executionId: started.executionId,
          initialData: options.initialData,
          startNodeId: options.startNodeId,
          hops: options.hops,
        });
      } catch (error) {
        console.warn(
          "[executions] Inngest is unreachable, running in process:",
          toUserErrorMessage(error),
        );
        await started.run();
      }
    },
  };
};

export const startTriggeredWorkflow = async (
  workflowId: string,
  options: Required<
    Pick<StartWorkflowOptions, "eventId" | "startNodeId" | "initialData">
  > &
    Pick<StartWorkflowOptions, "hops">,
): Promise<StartedWorkflow> => {
  try {
    return await startWorkflow(workflowId, undefined, options);
  } catch (error) {
    if (!(error instanceof WorkflowValidationError)) {
      throw error;
    }

    const { executionId, claimed } = await claimExecution(
      workflowId,
      options.eventId,
    );
    if (claimed) {
      publishRunStarted(workflowId, executionId);
      const message = await finishExecution(executionId, {
        context: options.initialData,
        error,
        hops: options.hops,
      });
      publishRunFinished(workflowId, executionId, "FAILED", message);
    }
    return { executionId, duplicate: !claimed, run: async () => {} };
  }
};
