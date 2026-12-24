import type { Anchor, Board, BoardEdge, Point, Side } from "../types";

const DIRECTIONS: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

const GAP = 7;

const findBox = (board: Board, id: string) => {
  const box =
    board.nodes.find((node) => node.id === id) ??
    board.zones?.find((zone) => zone.id === id);
  if (!box) throw new Error(`The board "${board.id}" has no "${id}"`);
  return box;
};

const getAnchor = (board: Board, [id, side, position = 0.5]: Anchor): Point => {
  const { x, y, w, h } = findBox(board, id);
  const { x: dx, y: dy } = DIRECTIONS[side];
  return {
    x: x + (dx === 0 ? w * position : dx > 0 ? w : 0) + dx * GAP,
    y: y + (dy === 0 ? h * position : dy > 0 ? h : 0) + dy * GAP,
  };
};

const round = (value: number) => Math.round(value * 10) / 10;

const mix = (a: number, b: number, c: number, d: number, t: number) => {
  const s = 1 - t;
  return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
};

export const routeEdge = (board: Board, edge: BoardEdge) => {
  const start = getAnchor(board, edge.from);
  const end = getAnchor(board, edge.to);
  const out = DIRECTIONS[edge.from[1]];
  const back = DIRECTIONS[edge.to[1]];
  const distance = Math.hypot(end.x - start.x, end.y - start.y);
  const pull = edge.pull ?? Math.max(18, distance * 0.42);
  const first = { x: start.x + out.x * pull, y: start.y + out.y * pull };
  const second = { x: end.x + back.x * pull, y: end.y + back.y * pull };

  const angle = Math.atan2(-back.y, -back.x);
  const wing = (turn: number) =>
    `${round(end.x - 13 * Math.cos(angle + turn))} ${round(end.y - 13 * Math.sin(angle + turn))}`;

  return {
    path: `M${round(start.x)} ${round(start.y)}C${round(first.x)} ${round(first.y)} ${round(second.x)} ${round(second.y)} ${round(end.x)} ${round(end.y)}`,
    head: `M${wing(0.48)}L${round(end.x)} ${round(end.y)}L${wing(-0.48)}`,
    ends: [start, end] as [Point, Point],
    middle: {
      x: round(mix(start.x, first.x, second.x, end.x, 0.5)),
      y: round(mix(start.y, first.y, second.y, end.y, 0.5)),
    },
  };
};

export type Area = { x: number; y: number; w: number; h: number };

export type Camera = { x: number; y: number; scale: number };

export const joinAreas = (areas: Area[]): Area | null => {
  if (areas.length === 0) return null;
  const x = Math.min(...areas.map((area) => area.x));
  const y = Math.min(...areas.map((area) => area.y));
  return {
    x,
    y,
    w: Math.max(...areas.map((area) => area.x + area.w)) - x,
    h: Math.max(...areas.map((area) => area.y + area.h)) - y,
  };
};

const PADDING = 26;

export const aimCamera = (
  area: Area,
  view: { width: number; height: number },
  maxScale: number,
): Camera => {
  const scale = Math.min(
    (view.width - PADDING * 2) / area.w,
    (view.height - PADDING * 2) / area.h,
    maxScale,
  );
  return {
    x: view.width / 2 - (area.x + area.w / 2) * scale,
    y: view.height / 2 - (area.y + area.h / 2) * scale,
    scale,
  };
};
