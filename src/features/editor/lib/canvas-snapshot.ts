import type { Edge, Node } from "@xyflow/react";
import { getBranch } from "@/features/executions/lib/branches";
import { STORED_SECRET_FLAG } from "@/features/workflows/lib/stored-secret";
import { NodeType } from "@/generated/prisma/enums";
import { createEdge, edgeKey } from "./graph";
import { getNodeLabel } from "./node-catalog";

export type CanvasSnapshot = { nodes: Node[]; edges: Edge[] };

export const createPlaceholderNode = (workflowId: string): Node => ({
  id: `initial-${workflowId}`,
  type: NodeType.INITIAL,
  position: { x: 0, y: 0 },
  data: {},
  deletable: false,
  draggable: false,
  selectable: false,
  ariaLabel: "Empty workflow",
});

export const normalizeCanvas = (
  workflowId: string,
  { nodes, edges }: CanvasSnapshot,
): CanvasSnapshot => {
  const steps = nodes.filter((node) => node.type !== NodeType.INITIAL);
  if (steps.length === 0) {
    const placeholder = nodes.find((node) => node.type === NodeType.INITIAL);
    const base = createPlaceholderNode(workflowId);
    return {
      nodes: [placeholder ? { ...base, id: placeholder.id } : base],
      edges: [],
    };
  }

  const types = new Map(steps.map((node) => [node.id, node.type]));
  const seen = new Set<string>();
  const cleanEdges: Edge[] = [];
  for (const edge of edges) {
    const clean = createEdge(
      edge.source,
      edge.target,
      getBranch(types.get(edge.source), edge.sourceHandle),
    );
    if (
      !types.has(edge.source) ||
      !types.has(edge.target) ||
      seen.has(clean.id)
    ) {
      continue;
    }
    seen.add(clean.id);
    cleanEdges.push(clean);
  }

  return {
    nodes: steps.map((node) =>
      node.ariaLabel ? node : { ...node, ariaLabel: getNodeLabel(node.type) },
    ),
    edges: cleanEdges,
  };
};

const stable = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entry]) => entry !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([key, entry]) => [key, stable(entry)]),
    );
  }
  return value;
};

const LIVE_DATA_KEYS = [STORED_SECRET_FLAG, "sample", "connectedAt"];

export const getLiveData = (data: Record<string, unknown> | undefined) =>
  Object.fromEntries(
    Object.entries(data ?? {}).filter(([key]) => LIVE_DATA_KEYS.includes(key)),
  );

export const withoutLiveData = (data: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(data).filter(([key]) => !LIVE_DATA_KEYS.includes(key)),
  );

const dataCache = new WeakMap<object, string>();

const serializeData = (data: Record<string, unknown> | undefined) => {
  if (!data) return "{}";
  const cached = dataCache.get(data);
  if (cached !== undefined) return cached;
  const serialized = JSON.stringify(stable(withoutLiveData(data)));
  dataCache.set(data, serialized);
  return serialized;
};

export const getCanvasFingerprint = (
  { nodes, edges }: CanvasSnapshot,
  { positions = true }: { positions?: boolean } = {},
) => {
  const steps = nodes.filter((node) => node.type !== NodeType.INITIAL);
  const nodeParts = steps
    .map(
      (node) =>
        `${node.id}|${node.type}|${positions ? `${node.position.x},${node.position.y}` : ""}|${serializeData(node.data)}`,
    )
    .sort();
  const edgeParts = edges.map(edgeKey).sort();
  return `${nodeParts.join("\n")}\n--\n${edgeParts.join("\n")}`;
};
