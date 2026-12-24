import rough from "roughjs";
import type {
  Board,
  BoardNode,
  BoardSketch,
  BoardZone,
  Stroke,
} from "../types";
import { compactPath } from "./compact-path";
import { routeEdge } from "./geometry";
import { INK, TONES } from "./tones";

const pen = rough.generator();

type Pen = NonNullable<Parameters<typeof pen.path>[1]>;

const toStrokes = (drawing: ReturnType<typeof pen.path>): Stroke[] =>
  pen.toPaths(drawing).map(({ d, stroke, strokeWidth }) => ({
    d: compactPath(d),
    stroke,
    width: strokeWidth,
  }));

const roundedBox = (x: number, y: number, w: number, h: number, r = 16) =>
  `M${x + r} ${y}L${x + w - r} ${y}Q${x + w} ${y} ${x + w} ${y + r}L${x + w} ${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}L${x + r} ${y + h}Q${x} ${y + h} ${x} ${y + h - r}L${x} ${y + r}Q${x} ${y} ${x + r} ${y}`;

const LID = 17;

const barrel = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y + LID}C${x} ${y - 6} ${x + w} ${y - 6} ${x + w} ${y + LID}L${x + w} ${y + h - LID}C${x + w} ${y + h + 6} ${x} ${y + h + 6} ${x} ${y + h - LID}Z`;

const barrelLid = (x: number, y: number, w: number) =>
  `M${x} ${y + LID}C${x} ${y + LID * 2 + 6} ${x + w} ${y + LID * 2 + 6} ${x + w} ${y + LID}`;

export const LANE_COUNT = 5;
export const LANE_TOP = 58;

const sketchNode = (node: BoardNode, seed: number) => {
  const { x, y, w, h, shape, tone } = node;
  const shapePath =
    shape === "database" ? barrel(x, y, w, h) : roundedBox(x, y, w, h);
  const line: Pen = { seed, stroke: INK, strokeWidth: 1.7, roughness: 1.1 };
  const outline = toStrokes(pen.path(shapePath, line));
  if (shape === "database") {
    outline.push(...toStrokes(pen.path(barrelLid(x, y, w), line)));
  }
  if (shape === "table") {
    outline.push(...toStrokes(pen.line(x, y + 42, x + w, y + 42, line)));
  }
  if (shape === "lanes") {
    const height = (h - LANE_TOP - 16) / LANE_COUNT;
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      outline.push(
        ...toStrokes(
          pen.rectangle(
            x + 16,
            y + LANE_TOP + lane * height,
            w - 32,
            height - 8,
            { ...line, seed: seed + lane, strokeWidth: 1.1 },
          ),
        ),
      );
    }
  }

  const filled = pen.path(
    shape === "table" ? roundedBox(x + 2, y + 2, w - 4, 40, 12) : shapePath,
    {
      seed,
      stroke: "none",
      fill: TONES[tone].fill,
      fillStyle: "hachure",
      hachureAngle: -41,
      hachureGap: 6.5,
      fillWeight: 2.4,
      roughness: 1.4,
    },
  );
  return {
    ...node,
    outline,
    fill: toStrokes(filled).filter(({ stroke }) => stroke !== "none"),
  };
};

const sketchZone = (zone: BoardZone, seed: number) => ({
  ...zone,
  outline: toStrokes(
    pen.path(roundedBox(zone.x, zone.y, zone.w, zone.h, 26), {
      seed,
      stroke: "#868e96",
      strokeWidth: 1.4,
      roughness: 1.5,
      ...(zone.dashed
        ? { strokeLineDash: [9, 9], disableMultiStroke: true }
        : {}),
    }),
  ),
});

export const sketchBoard = (board: Board): BoardSketch => ({
  id: board.id,
  width: board.width,
  height: board.height,
  nodes: board.nodes.map((node, index) => sketchNode(node, 11 + index * 7)),
  zones: (board.zones ?? []).map((zone, index) =>
    sketchZone(zone, 301 + index * 5),
  ),
  edges: board.edges.map((edge, index) => {
    const route = routeEdge(board, edge);
    const line: Pen = {
      seed: 501 + index * 3,
      stroke: INK,
      strokeWidth: 1.5,
      roughness: 0.9,
      preserveVertices: true,
    };
    return {
      ...edge,
      path: route.path,
      middle: route.middle,
      lines: [
        ...toStrokes(pen.path(route.path, line)),
        ...toStrokes(pen.path(route.head, line)),
      ],
    };
  }),
});
