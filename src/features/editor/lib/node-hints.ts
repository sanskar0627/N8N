import type { Edge, Node } from "@xyflow/react";
import { NodeType } from "@/generated/prisma/enums";
import type { NodeHint } from "../context";
import { getDownstreamIds } from "./graph";
import { getSetupProblem, isTriggerType } from "./node-catalog";
import { getNodeUnknownVariables } from "./variables";

export const getNodeHints = (
  nodes: readonly Node[],
  edges: readonly Edge[],
): Record<string, NodeHint> => {
  const reachable = new Set(
    nodes
      .filter((node) => isTriggerType(node.type))
      .flatMap((node) => [...getDownstreamIds(node.id, edges)]),
  );

  const hints: Record<string, NodeHint> = {};
  for (const node of nodes) {
    if (node.type === NodeType.INITIAL || isTriggerType(node.type)) continue;

    const setupProblem = getSetupProblem(node.type, node.data);
    if (setupProblem) {
      hints[node.id] = { tone: "warning", message: setupProblem };
      continue;
    }
    if (!reachable.has(node.id)) {
      hints[node.id] = { tone: "muted", message: "Not connected to a trigger" };
      continue;
    }
    const [unknown] = getNodeUnknownVariables(node, nodes, edges);
    if (unknown) {
      hints[node.id] = {
        tone: "warning",
        message: `No earlier step provides "${unknown}"`,
      };
    }
  }
  return hints;
};
