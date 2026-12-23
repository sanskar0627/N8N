import { createId } from "@paralleldrive/cuid2";
import { NonRetriableError } from "inngest";
import { describeFailedStep } from "@/features/executions/lib/announce-failure";
import { createBranchTracker } from "@/features/executions/lib/branch-tracker";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import {
  activeRuns,
  claimExecution,
  finishExecution,
  MAX_RUN_MS,
} from "@/features/executions/lib/execution-store";
import { runNode } from "@/features/executions/lib/run-node";
import {
  hasTooManyRuns,
  TOO_MANY_RUNS_MESSAGE,
  withRunSlot,
} from "@/features/executions/lib/run-slots";
import {
  publishNodeStatus,
  publishRunFinished,
  publishRunStarted,
} from "@/features/executions/lib/status-bus";
import { findStepWarnings } from "@/features/executions/lib/step-warnings";
import { WorkflowValidationError } from "@/features/executions/lib/workflow-error";
import {
  buildExecutionPlan,
  type PlanConnection,
  type PlanNode,
} from "@/features/executions/lib/workflow-plan";
import type { WorkflowContext } from "@/features/executions/types";
import prisma from "@/lib/db";

export { WorkflowValidationError };

export type DirectExecutorNode = {
  id: string;
  type: string;
  data?: unknown;
};

export type DirectExecutorConnection = {
  fromNodeId: string;
  toNodeId: string;
  fromOutput?: string | null;
  toInput?: string | null;
};

export type WorkflowGraph = {
  nodes: DirectExecutorNode[];
  connections: DirectExecutorConnection[];
};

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
};

const runPlan = async ({
  executionId,
  workflowId,
  userId,
  nodes,
  connections,
  options,
}: RunParams) => {
  const deadline = Date.now() + MAX_RUN_MS;
  const warnings: string[] = [];
  const branches = createBranchTracker(nodes, connections);
  let context: WorkflowContext = { ...options.initialData };

  for (const node of nodes) {
    if (branches.isSkipped(node.id)) continue;

    publishNodeStatus(workflowId, {
      executionId,
      nodeId: node.id,
      status: "loading",
    });

    try {
      if (Date.now() > deadline) {
        throw new NonRetriableError(
          "This run took longer than 30 minutes and was stopped.",
        );
      }
      warnings.push(
        ...findStepWarnings(node, context, branches.getSkippedNames()),
      );
      context = await runNode({
        node,
        workflowId,
        userId,
        context,
        executionId,
        timeoutMs: options.nodeTimeoutMs,
        hops: options.hops,
      });
    } catch (error) {
      publishNodeStatus(workflowId, {
        executionId,
        nodeId: node.id,
        status: "error",
        error: toUserErrorMessage(error),
      });
      const message = await finishExecution(executionId, {
        context,
        warnings,
        skipped: branches.getSkippedNames(),
        error,
        failedStep: describeFailedStep(node),
        hops: options.hops,
      });
      publishRunFinished(workflowId, executionId, "FAILED", message);
      return;
    }

    const { branch, skippedIds } = branches.finish(node, context);
    publishNodeStatus(workflowId, {
      executionId,
      nodeId: node.id,
      status: "success",
      ...(branch ? { branch } : {}),
    });
    for (const nodeId of skippedIds) {
      publishNodeStatus(workflowId, { executionId, nodeId, status: "skipped" });
    }
  }

  await finishExecution(executionId, {
    context,
    warnings,
    skipped: branches.getSkippedNames(),
  });
  publishRunFinished(workflowId, executionId, "SUCCESS");
};

export const startWorkflowDirect = async (
  workflowId: string,
  graph?: WorkflowGraph,
  options: StartWorkflowOptions = {},
): Promise<StartedWorkflow> => {
  const workflow = await prisma.workflow.findUnique({
    where: { id: workflowId },
    include: { nodes: true, connection: true },
  });
  if (!workflow) {
    throw new WorkflowValidationError("Workflow not found.");
  }

  const connections = graph?.connections ?? workflow.connection;
  const savedNodes = new Map(workflow.nodes.map((node) => [node.id, node]));
  const nodes = buildExecutionPlan(
    (graph?.nodes ?? workflow.nodes).map(({ id, type, data }) => ({
      id,
      type: savedNodes.get(id)?.type ?? type,
      data: savedNodes.get(id)?.data ?? data,
    })),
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
    running = withRunSlot(workflow.userId, () =>
      runPlan({
        executionId,
        workflowId,
        userId: workflow.userId,
        nodes,
        connections,
        options,
      }),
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
      .finally(() => activeRuns.delete(executionId));
    return running;
  };

  return { executionId, duplicate: false, run };
};
