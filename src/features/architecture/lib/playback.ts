import type { BoardSketch, Hop, Scene, Story, StoryStep } from "../types";
import { type Area, joinAreas } from "./geometry";

const SPEED = 330;
const SHORTEST_HOP_MS = 750;
const LONGEST_HOP_MS = 1_700;
const REST_MS = 1_300;

export type TimedHop = Hop & { start: number; end: number };

export const timeHops = (
  hops: Hop[],
  getLength: (edge: string) => number,
  pace = 1,
) => {
  const timed: TimedHop[] = [];
  let groupStart = 0;
  let groupEnd = 0;

  for (const hop of hops) {
    if (!hop.together) groupStart = groupEnd;
    const travel =
      pace *
      Math.min(
        LONGEST_HOP_MS,
        Math.max(SHORTEST_HOP_MS, (getLength(hop.edge) / SPEED) * 1_000),
      );
    const end = groupStart + travel;
    groupEnd = Math.max(groupEnd, end);
    timed.push({ ...hop, start: groupStart, end });
  }
  return { timed, total: groupEnd + REST_MS };
};

export const ease = (t: number) =>
  t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

const READING_START_MS = 2_500;
const READING_MS_PER_LETTER = 42;

export const getReadingTime = ({ title, text, moves = [], why }: StoryStep) =>
  READING_START_MS +
  [title, text, ...moves, why].join("").length * READING_MS_PER_LETTER;

export const numberHops = (hops: Hop[]) => {
  let number = 0;
  return hops.map(({ together }) => {
    if (!together) number++;
    return number;
  });
};

export const isShown = ({ shown }: Scene, id: string) =>
  !shown || shown.includes(id);

export const findActive = (board: BoardSketch, step: Scene) => {
  const edges = new Set((step.hops ?? []).map(({ edge }) => edge));
  const nodes = new Set(step.active ?? []);
  for (const { id, from, to } of board.edges) {
    if (!edges.has(id)) continue;
    nodes.add(from[0]);
    nodes.add(to[0]);
  }
  for (const id of Object.keys(step.states ?? {})) nodes.add(id);
  const showsEverything = nodes.size === 0;
  return {
    edges,
    isLit: (id: string) => showsEverything || nodes.has(id),
    nodes: [...nodes],
  };
};

const findBusy = (board: BoardSketch, step: Scene) => {
  if (!step.states) return findActive(board, step).nodes;
  const { nodes } = findActive(board, { ...step, states: undefined });
  const busy = Object.entries(step.states).flatMap(([id, state]) =>
    state === "running" || state === "failed" ? [id] : [],
  );
  return [...nodes, ...busy];
};

export const getTripArea = (
  board: BoardSketch,
  hops: Hop[],
  latest: number,
): Area | null => {
  let first = latest;
  while (hops[first]?.together && first > 0) first--;
  let last = latest;
  while (hops[last + 1]?.together) last++;
  const trips = hops.slice(first, last + 1).map(({ edge }) => edge);
  const ends = board.edges
    .filter(({ id }) => trips.includes(id))
    .flatMap(({ from, to }) => [from[0], to[0]]);
  return joinAreas(board.nodes.filter(({ id }) => ends.includes(id)));
};

const READABLE_SCALE = 0.62;

export const isReadable = (
  { width, height }: { width: number; height: number },
  view: { width: number; height: number },
) => Math.min(view.width / width, view.height / height) >= READABLE_SCALE;

export const getFocusArea = (board: BoardSketch, step: Scene): Area => {
  const whole = { x: 0, y: 0, w: board.width, h: board.height };
  if (step.focus === "all") return whole;
  const ids = step.shown ?? step.focus ?? findBusy(board, step);
  return joinAreas(board.nodes.filter(({ id }) => ids.includes(id))) ?? whole;
};

export type Place = { story: number; step: number };

export const move = (
  stories: Story[],
  { story, step }: Place,
  by: 1 | -1,
): Place => {
  const next = step + by;
  if (next >= 0 && next < stories[story].steps.length) {
    return { story, step: next };
  }
  const other = story + by;
  if (other < 0 || other >= stories.length) return { story, step };
  return {
    story: other,
    step: by === 1 ? 0 : stories[other].steps.length - 1,
  };
};

export const toHash = (stories: Story[], { story, step }: Place) =>
  `#${stories[story].id}-${step + 1}`;

export const fromHash = (stories: Story[], hash: string): Place | null => {
  const [, id, number] = hash.match(/^#([a-z]+)(?:-(\d+))?$/) ?? [];
  const story = stories.findIndex((candidate) => candidate.id === id);
  if (story < 0) return null;
  const step = Number(number ?? 1) - 1;
  return { story, step: stories[story].steps[step] ? step : 0 };
};
