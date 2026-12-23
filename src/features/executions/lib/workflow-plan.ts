import { WorkflowValidationError } from "@/features/executions/lib/workflow-error";
import { NodeType } from "@/generated/prisma/enums";
import { reachableFrom, topologicalSort } from "@/inngest/utils";

export type PlanNode = {
  id: string;
  type: string;
  data?: unknown;
};

export type PlanConnection = {
  fromNodeId: string;
  toNodeId: string;
};

const EVENT_TRIGGER_TYPES: string[] = [
  NodeType.GOOGLE_FORM_TRIGGER,
  NodeType.STRIPE_TRIGGER,
];

const findStartIds = (nodes: PlanNode[], startNodeId?: string) => {
  if (startNodeId) {
    if (!nodes.some((node) => node.id === startNodeId)) {
      throw new WorkflowValidationError(
        "The trigger that started this run is no longer in the workflow.",
      );
    }
    return [startNodeId];
  }

  const manualIds = nodes
    .filter((node) => node.type === NodeType.MANUAL_TRIGGER)
    .map((node) => node.id);
  if (manualIds.length > 0) {
    return manualIds;
  }

  throw new WorkflowValidationError(
    nodes.some((node) => EVENT_TRIGGER_TYPES.includes(node.type))
      ? "This workflow only runs when its trigger receives an event. Add a Manual Trigger to run it by hand."
      : "Add a trigger to this workflow, then connect it to at least one step.",
  );
};

export const buildExecutionPlan = <T extends PlanNode>(
  nodes: T[],
  connections: PlanConnection[],
  startNodeId?: string,
): T[] => {
  const executable = nodes.filter((node) => node.type !== NodeType.INITIAL);
  const executableIds = new Set(executable.map((node) => node.id));
  const startIds = findStartIds(executable, startNodeId);

  const scoped = reachableFrom(
    startIds,
    executable,
    connections.filter(
      (connection) =>
        executableIds.has(connection.fromNodeId) &&
        executableIds.has(connection.toNodeId),
    ),
  );

  if (!startNodeId && scoped.connections.length === 0) {
    throw new WorkflowValidationError(
      "Nothing is connected to the Manual Trigger. Connect it to at least one step, then try again.",
    );
  }

  return topologicalSort(scoped.nodes, scoped.connections);
};
