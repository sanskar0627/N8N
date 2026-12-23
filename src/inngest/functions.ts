import { NonRetriableError } from "inngest";
import {
  claimExecution,
  finishExecution,
} from "@/features/executions/lib/execution-store";
import { loadWorkflowGraph } from "@/features/executions/lib/load-graph";
import { runNode } from "@/features/executions/lib/run-node";
import { describeOutcome, runSteps } from "@/features/executions/lib/run-steps";
import {
  publishRunFinished,
  publishRunStarted,
} from "@/features/executions/lib/status-bus";
import { WorkflowValidationError } from "@/features/executions/lib/workflow-error";
import { buildExecutionPlan } from "@/features/executions/lib/workflow-plan";
import type { WorkflowContext } from "@/features/executions/types";
import { ExecutionStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { inngest } from "./client";

type ExecuteWorkflowData = {
  workflowId?: string;
  executionId?: string;
  initialData?: WorkflowContext;
  startNodeId?: string;
  hops?: number;
};

const findExecution = (eventId: string, executionId?: string) =>
  prisma.execution.findUnique({
    where: executionId ? { id: executionId } : { inngestEventId: eventId },
    select: { id: true, status: true, workflowId: true },
  });

const loadWorkflow = async (workflowId: string) => {
  const workflow = await loadWorkflowGraph(workflowId);
  if (!workflow) {
    throw new NonRetriableError("Workflow not found.");
  }
  return workflow;
};

export const executeWorkflow = inngest.createFunction(
  {
    id: "execute-workflow",
    retries: 3,
    onFailure: async ({ event }) => {
      const data = event.data.event.data as ExecuteWorkflowData;
      const execution = await findExecution(
        event.data.event.id ?? "",
        data.executionId,
      );
      if (execution?.status !== ExecutionStatus.RUNNING) {
        return;
      }

      const error = Object.assign(new Error(event.data.error.message), {
        stack: event.data.error.stack,
      });
      const message = await finishExecution(execution.id, {
        context: data.initialData ?? {},
        error,
        hops: data.hops,
      });
      publishRunFinished(execution.workflowId, execution.id, "FAILED", message);
    },
  },
  { event: "workflows/execute.workflow" },
  async ({ event, step }) => {
    const inngestEventId = event.id;
    const { workflowId, initialData, startNodeId, hops, ...data } =
      event.data as ExecuteWorkflowData;

    if (!inngestEventId || !workflowId)
      throw new NonRetriableError("Event ID or Workflow ID is missing");

    const { executionId, status } = await step.run(
      "create-execution",
      async () => {
        const existing = await findExecution(inngestEventId, data.executionId);
        if (existing) {
          return { executionId: existing.id, status: existing.status };
        }

        const claim = await claimExecution(workflowId, inngestEventId);
        publishRunStarted(workflowId, claim.executionId);
        return {
          executionId: claim.executionId,
          status: ExecutionStatus.RUNNING,
        };
      },
    );
    if (status !== ExecutionStatus.RUNNING) {
      return { workflowId, executionId };
    }

    const plan = await step.run("plan-workflow", async () => {
      const { nodes, connections } = await loadWorkflow(workflowId);
      try {
        const planned = buildExecutionPlan(nodes, connections, startNodeId);
        return {
          nodeIds: planned.map((node) => node.id),
          connections,
        };
      } catch (error) {
        throw error instanceof WorkflowValidationError
          ? new NonRetriableError(error.message)
          : error;
      }
    });

    const { nodes, userId } = await loadWorkflow(workflowId);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const { failures, ...outcome } = await runSteps({
      workflowId,
      executionId,
      nodes: plan.nodeIds.map((id) => nodeById.get(id) ?? { id, type: "" }),
      connections: plan.connections,
      initialData,
      maxAtOnce: 1,
      runStep: (node, context) => {
        if (!nodeById.has(node.id)) {
          throw new NonRetriableError(
            "A step was deleted while the workflow was running.",
          );
        }
        return runNode({
          node,
          workflowId,
          userId,
          context,
          executionId,
          hops,
          step,
        });
      },
    });

    const [failure] = failures;
    await step.run(
      failure ? `fail-execution:${failure.node.id}` : "update-execution",
      async () => {
        const message = await finishExecution(executionId, {
          ...outcome,
          ...describeOutcome(failures),
          hops,
        });
        publishRunFinished(
          workflowId,
          executionId,
          failure ? "FAILED" : "SUCCESS",
          message,
        );
      },
    );

    return { workflowId, executionId };
  },
);
