import {
  type Branch,
  getBranch,
  hasBranches,
} from "@/features/executions/lib/branches";
import { asRecord } from "@/features/executions/lib/record";
import type {
  PlanConnection,
  PlanNode,
} from "@/features/executions/lib/workflow-plan";
import type { WorkflowContext } from "@/features/executions/types";

const getStepName = (node: PlanNode) => {
  const { variableName } = asRecord(node.data);
  return typeof variableName === "string" && variableName
    ? variableName
    : node.type;
};

const getChosenBranch = (
  node: PlanNode,
  context: WorkflowContext,
): Branch | undefined => {
  if (!hasBranches(node.type)) return undefined;
  return asRecord(context[getStepName(node)]).result === true ? "yes" : "no";
};

export const createBranchTracker = (
  nodes: PlanNode[],
  connections: PlanConnection[],
) => {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const outgoing = new Map<string, PlanConnection[]>();
  const unresolved = new Map<string, number>();
  const reached = new Set<string>();
  const skipped = new Set<string>();

  for (const connection of connections) {
    const { fromNodeId, toNodeId } = connection;
    if (!nodeById.has(fromNodeId) || !nodeById.has(toNodeId)) continue;
    outgoing.set(fromNodeId, [...(outgoing.get(fromNodeId) ?? []), connection]);
    unresolved.set(toNodeId, (unresolved.get(toNodeId) ?? 0) + 1);
  }

  const resolveOutputs = (
    nodeId: string,
    isTaken: (connection: PlanConnection) => boolean,
  ): string[] =>
    (outgoing.get(nodeId) ?? []).flatMap((connection) => {
      const { toNodeId } = connection;
      if (isTaken(connection)) reached.add(toNodeId);

      const remaining = (unresolved.get(toNodeId) ?? 0) - 1;
      unresolved.set(toNodeId, remaining);
      if (remaining > 0 || reached.has(toNodeId)) return [];

      skipped.add(toNodeId);
      return [toNodeId, ...resolveOutputs(toNodeId, () => false)];
    });

  return {
    isSkipped: (nodeId: string) => skipped.has(nodeId),
    getSkippedNames: (isVisible: (nodeId: string) => boolean = () => true) =>
      nodes
        .filter(({ id }) => skipped.has(id) && isVisible(id))
        .map(getStepName),
    finish: (
      node: PlanNode,
      context: WorkflowContext,
    ): { branch?: Branch; skippedIds: string[] } => {
      const branch = getChosenBranch(node, context);
      const skippedIds = resolveOutputs(
        node.id,
        ({ fromOutput }) =>
          branch === undefined || getBranch(node.type, fromOutput) === branch,
      );
      return { ...(branch ? { branch } : {}), skippedIds };
    },
  };
};

export type BranchTracker = ReturnType<typeof createBranchTracker>;
