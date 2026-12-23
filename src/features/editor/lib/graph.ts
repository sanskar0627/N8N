import type { Connection, Edge, Node } from "@xyflow/react";
import {
  BRANCHES,
  type Branch,
  getBranch,
  hasBranches,
  isBranch,
} from "@/features/executions/lib/branches";
import { NodeType } from "@/generated/prisma/enums";
import { getSetupProblem, isTriggerType, lowerFirst } from "./node-catalog";
import { getStepLabel } from "./step-name";

export const SOURCE_HANDLE = "source-1";
export const TARGET_HANDLE = "target-1";

type GraphEdge = Pick<Edge, "source" | "target"> & {
  sourceHandle?: string | null;
};
type GraphNode = Pick<Node, "id" | "type" | "data">;

export const edgeKey = ({ source, target, sourceHandle }: GraphEdge) =>
  `${source}${isBranch(sourceHandle) ? `:${sourceHandle}` : ""}->${target}`;

export const createEdge = (
  source: string,
  target: string,
  branch: Branch | null = null,
): Edge => ({
  id: edgeKey({ source, target, sourceHandle: branch }),
  source,
  target,
  sourceHandle: branch ?? SOURCE_HANDLE,
  targetHandle: TARGET_HANDLE,
});

export const pickBranch = (
  node: Pick<Node, "id" | "type">,
  edges: readonly GraphEdge[],
): Branch | null => {
  if (!hasBranches(node.type)) return null;
  const isFree = (branch: Branch) =>
    !edges.some(
      (edge) =>
        edge.source === node.id &&
        getBranch(node.type, edge.sourceHandle) === branch,
    );
  return BRANCHES.find(isFree) ?? "yes";
};

const walk = (
  startId: string,
  edges: readonly GraphEdge[],
  from: "source" | "target",
) => {
  const to = from === "source" ? "target" : "source";
  const seen = new Set<string>();
  const queue = [startId];
  while (queue.length > 0) {
    const current = queue.shift();
    for (const edge of edges) {
      if (edge[from] === current && !seen.has(edge[to])) {
        seen.add(edge[to]);
        queue.push(edge[to]);
      }
    }
  }
  return seen;
};

export const getUpstreamIds = (nodeId: string, edges: readonly GraphEdge[]) =>
  walk(nodeId, edges, "target");

export const getDownstreamIds = (nodeId: string, edges: readonly GraphEdge[]) =>
  walk(nodeId, edges, "source");

export const getConnectionProblem = (
  connection: Pick<Connection, "source" | "target"> & {
    sourceHandle?: string | null;
  },
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): string | null => {
  const { source, target } = connection;
  const sourceNode = nodes.find((node) => node.id === source);
  const targetNode = nodes.find((node) => node.id === target);

  if (!sourceNode || !targetNode) return "Connect two steps";
  if (source === target) return "A step can't connect to itself";
  if (
    sourceNode.type === NodeType.INITIAL ||
    targetNode.type === NodeType.INITIAL
  ) {
    return "Add a step first";
  }
  if (isTriggerType(targetNode.type)) {
    return "Triggers start a workflow, so nothing can lead into them";
  }
  const branch = getBranch(sourceNode.type, connection.sourceHandle);
  if (
    edges.some(
      (edge) =>
        edge.source === source &&
        edge.target === target &&
        getBranch(sourceNode.type, edge.sourceHandle) === branch,
    )
  ) {
    return "These steps are already connected";
  }
  if (getDownstreamIds(target, edges).has(source)) {
    return "This would create a loop";
  }
  return null;
};

export const getRunBlocker = (
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
  testTriggerId?: string,
): { message: string; nodeId?: string } | null => {
  const trigger = nodes.find((node) =>
    testTriggerId
      ? node.id === testTriggerId
      : node.type === NodeType.MANUAL_TRIGGER,
  );
  if (!trigger) {
    return { message: "Add a manual trigger to run this workflow yourself" };
  }

  const reachable = getDownstreamIds(trigger.id, edges);
  if (reachable.size === 0) {
    return {
      message: testTriggerId
        ? `Add a step after ${getStepLabel(trigger)} first`
        : "Connect the manual trigger to a step first",
      nodeId: trigger.id,
    };
  }

  for (const node of nodes) {
    if (!reachable.has(node.id)) continue;
    const problem = getSetupProblem(node.type, node.data);
    if (problem) {
      return {
        message: `${getStepLabel(node)} isn't ready: ${lowerFirst(problem)}`,
        nodeId: node.id,
      };
    }
  }
  return null;
};
