import { NonRetriableError } from "inngest";
import { describeFailedStep } from "@/features/executions/lib/announce-failure";
import { createBranchTracker } from "@/features/executions/lib/branch-tracker";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import {
  claimExecution,
  finishExecution,
} from "@/features/executions/lib/execution-store";
import { runNode } from "@/features/executions/lib/run-node";
import {
  publishNodeStatus,
  publishRunFinished,
  publishRunStarted,
} from "@/features/executions/lib/status-bus";
import { findStepWarnings } from "@/features/executions/lib/step-warnings";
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
  const workflow = await prisma.workflow.findUnique({
    where: { id: workflowId },
    include: { nodes: true, connection: true },
  });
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
      const { nodes, connection } = await loadWorkflow(workflowId);
      try {
        const planned = buildExecutionPlan(nodes, connection, startNodeId);
        return {
          nodeIds: planned.map((node) => node.id),
          connections: connection.map(
            ({ fromNodeId, toNodeId, fromOutput }) => ({
              fromNodeId,
              toNodeId,
              fromOutput,
            }),
          ),
        };
      } catch (error) {
        throw error instanceof WorkflowValidationError
          ? new NonRetriableError(error.message)
          : error;
      }
    });

    const { nodes, userId } = await loadWorkflow(workflowId);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const plannedNodes = plan.nodeIds.map(
      (id) => nodeById.get(id) ?? { id, type: "" },
    );
    const branches = createBranchTracker(plannedNodes, plan.connections);
    const warnings: string[] = [];
    let context: WorkflowContext = { ...initialData };

    const fail = async (nodeId: string, error: unknown) => {
      await step.run(`fail-execution:${nodeId}`, async () => {
        publishNodeStatus(workflowId, {
          executionId,
          nodeId,
          status: "error",
          error: toUserErrorMessage(error),
        });
        const message = await finishExecution(executionId, {
          context,
          warnings,
          skipped: branches.getSkippedNames(),
          error,
          failedStep: describeFailedStep(nodeById.get(nodeId)),
          hops,
        });
        publishRunFinished(workflowId, executionId, "FAILED", message);
      });
    };

    for (const nodeId of plan.nodeIds) {
      if (branches.isSkipped(nodeId)) continue;

      publishNodeStatus(workflowId, { executionId, nodeId, status: "loading" });

      const node = nodeById.get(nodeId);
      try {
        if (!node) {
          throw new NonRetriableError(
            "A step was deleted while the workflow was running.",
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
          hops,
          step,
        });
      } catch (error) {
        await fail(nodeId, error);
        return { workflowId, executionId };
      }

      const { branch, skippedIds } = branches.finish(
        node ?? { id: nodeId, type: "" },
        context,
      );
      publishNodeStatus(workflowId, {
        executionId,
        nodeId,
        status: "success",
        ...(branch ? { branch } : {}),
      });
      for (const skippedId of skippedIds) {
        publishNodeStatus(workflowId, {
          executionId,
          nodeId: skippedId,
          status: "skipped",
        });
      }
    }

    await step.run("update-execution", async () => {
      await finishExecution(executionId, {
        context,
        warnings,
        skipped: branches.getSkippedNames(),
      });
      publishRunFinished(workflowId, executionId, "SUCCESS");
    });

    return { workflowId, executionId };
  },
);
