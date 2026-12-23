import type { Edge } from "@xyflow/react";
import { BRANCH_LABELS, isBranch } from "@/features/executions/lib/branches";

export const withEdgeLabels = (
  edges: readonly Edge[],
  stepNames: ReadonlyMap<string, string>,
): Edge[] =>
  edges.map((edge) => {
    const from = stepNames.get(edge.source) ?? "a step";
    const to = stepNames.get(edge.target) ?? "a step";
    const branch = isBranch(edge.sourceHandle)
      ? `, when ${BRANCH_LABELS[edge.sourceHandle]}`
      : "";
    return { ...edge, ariaLabel: `Connection from ${from} to ${to}${branch}` };
  });
