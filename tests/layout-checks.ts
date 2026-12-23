import assert from "node:assert/strict";

type Point = { x: number; y: number };
type Box = { left: number; right: number; top: number; bottom: number };

const NODE_SIZE = 60;
const LABEL_HEIGHT = 56;
const HANDLE_Y: Record<string, number> = { yes: 12, no: 48 };

const getBox = ({ x, y }: Point): Box => ({
  left: x - 20,
  right: x + NODE_SIZE + 20,
  top: y,
  bottom: y + NODE_SIZE + LABEL_HEIGHT,
});

const drawCurve = (from: Point, to: Point): Point[] => {
  const middle = (from.x + to.x) / 2;
  return Array.from({ length: 101 }, (_, index) => {
    const t = index / 100;
    const [a, b, c, d] = [
      (1 - t) ** 3,
      3 * (1 - t) ** 2 * t,
      3 * (1 - t) * t ** 2,
      t ** 3,
    ];
    return {
      x: a * from.x + b * middle + c * middle + d * to.x,
      y: a * from.y + b * from.y + c * to.y + d * to.y,
    };
  });
};

const areCrossing = (first: Point[], second: Point[]) => {
  const side = (a: Point, b: Point, c: Point) =>
    Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  return first.slice(1).some((b, i) =>
    second.slice(1).some((d, j) => {
      const [a, c] = [first[i], second[j]];
      return (
        side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
      );
    }),
  );
};

type LayoutNode = {
  id: string;
  type?: string;
  position: Point;
  data: Record<string, unknown>;
};
type LayoutEdge = {
  source: string;
  target: string;
  sourceHandle?: string | null;
};

export const assertTidyLayout = ({
  nodes,
  edges,
}: {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
}) => {
  const nameOf = (nodeId: string) => {
    const node = nodes.find((candidate) => candidate.id === nodeId);
    return String(node?.data.variableName ?? node?.type);
  };

  for (const [index, { position }] of nodes.entries()) {
    for (const other of nodes.slice(index + 1)) {
      assert.ok(
        Math.abs(position.x - other.position.x) >= 160 ||
          Math.abs(position.y - other.position.y) >= 140,
        `${nameOf(nodes[index].id)} is too close to ${nameOf(other.id)}`,
      );
    }
  }

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const curves = edges.map(({ source, target, sourceHandle }) => {
    const from = byId.get(source) as LayoutNode;
    const to = byId.get(target) as LayoutNode;
    assert.ok(from.position.x < to.position.x);
    const points = drawCurve(
      {
        x: from.position.x + NODE_SIZE,
        y: from.position.y + (HANDLE_Y[sourceHandle ?? ""] ?? 30),
      },
      { x: to.position.x, y: to.position.y + 30 },
    );
    return { source, target, points };
  });

  for (const { source, target, points } of curves) {
    const label = `${nameOf(source)} to ${nameOf(target)}`;
    for (const node of nodes) {
      if (node.id === source || node.id === target) continue;
      const box = getBox(node.position);
      assert.ok(
        points.every(
          ({ x, y }) =>
            x < box.left || x > box.right || y < box.top || y > box.bottom,
        ),
        `${label} runs over ${nameOf(node.id)}`,
      );
    }
    for (const other of curves) {
      if (other.source === source || other.target === target) continue;
      assert.ok(
        !areCrossing(points, other.points),
        `${label} crosses ${nameOf(other.source)} to ${nameOf(other.target)}`,
      );
    }
  }
};
