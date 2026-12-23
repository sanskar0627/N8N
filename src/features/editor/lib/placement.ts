import type { Edge, Node, XYPosition } from "@xyflow/react";
import type { Branch } from "@/features/executions/lib/branches";
import { isTriggerType } from "./node-catalog";

export const GRID = 20;
export const COLUMN_GAP = 200;
export const ROW_GAP = 160;

const BRANCH_OFFSETS: Record<Branch, number> = {
  yes: -ROW_GAP / 2,
  no: ROW_GAP / 2,
};
const CLEAR_X = 160;
const CLEAR_Y = 140;

const snap = (value: number) => Math.round(value / GRID) * GRID;

type PlacedNode = Pick<Node, "id" | "type" | "position" | "selected">;

const isFree = (position: XYPosition, nodes: readonly PlacedNode[]) =>
  nodes.every(
    (node) =>
      Math.abs(node.position.x - position.x) >= CLEAR_X ||
      Math.abs(node.position.y - position.y) >= CLEAR_Y,
  );

export const findFreePosition = (
  wanted: XYPosition,
  nodes: readonly PlacedNode[],
): XYPosition => {
  const start = { x: snap(wanted.x), y: snap(wanted.y) };
  for (let row = 0; row <= nodes.length; row++) {
    for (const direction of row === 0 ? [0] : [1, -1]) {
      const position = { x: start.x, y: start.y + direction * row * ROW_GAP };
      if (isFree(position, nodes)) return position;
    }
  }
  return start;
};

export const getPositionAfter = (
  anchor: PlacedNode,
  nodes: readonly PlacedNode[],
  branch: Branch | null = null,
) =>
  findFreePosition(
    {
      x: anchor.position.x + COLUMN_GAP,
      y: anchor.position.y + (branch ? BRANCH_OFFSETS[branch] : 0),
    },
    nodes,
  );

export const pickAnchor = (
  nodes: readonly PlacedNode[],
  edges: readonly Pick<Edge, "source" | "target">[],
): PlacedNode | undefined => {
  const selected = nodes.filter((node) => node.selected);
  if (selected.length === 1) return selected[0];

  const isLeaf = (node: PlacedNode) =>
    !edges.some((edge) => edge.source === node.id);
  const isConnected = (node: PlacedNode) =>
    isTriggerType(node.type) || edges.some((edge) => edge.target === node.id);

  const leaves = nodes.filter((node) => isLeaf(node) && isConnected(node));
  const candidates = leaves.length > 0 ? leaves : nodes.filter(isLeaf);
  return candidates.reduce<PlacedNode | undefined>(
    (last, node) => (!last || node.position.x >= last.position.x ? node : last),
    undefined,
  );
};

export const planTrigger = (
  nodes: readonly PlacedNode[],
  edges: readonly Pick<Edge, "source" | "target">[],
): { position: XYPosition; targetId?: string } => {
  if (nodes.length === 0) return { position: { x: 0, y: 0 } };

  const roots = nodes.filter(
    (node) =>
      !isTriggerType(node.type) &&
      !edges.some((edge) => edge.target === node.id),
  );
  const triggers = nodes.filter((node) => isTriggerType(node.type));

  if (roots.length > 0 && triggers.length === 0) {
    const first = roots.reduce((left, node) =>
      node.position.x < left.position.x ? node : left,
    );
    return {
      position: findFreePosition(
        { x: first.position.x - COLUMN_GAP, y: first.position.y },
        nodes,
      ),
      targetId: roots.length === 1 ? first.id : undefined,
    };
  }

  const reference = triggers[0] ?? nodes[0];
  const targets = edges.filter((edge) => edge.source === reference.id);
  return {
    position: findFreePosition(
      { x: reference.position.x, y: reference.position.y + ROW_GAP },
      nodes,
    ),
    targetId: targets.length === 1 ? targets[0].target : undefined,
  };
};
