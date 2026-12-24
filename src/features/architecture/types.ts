export type Side = "top" | "right" | "bottom" | "left";

export type Tone =
  | "blue"
  | "orange"
  | "yellow"
  | "green"
  | "violet"
  | "red"
  | "grey";

export type BoardNode = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  lines?: string[];
  tone: Tone;
  shape?: "box" | "database" | "table" | "lanes" | "upright";
  logos?: string[];
  about: string;
  file?: string;
};

export type BoardZone = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  dashed?: boolean;
};

export type Anchor = [node: string, side: Side, position?: number];

export type BoardEdge = {
  id: string;
  from: Anchor;
  to: Anchor;
  pull?: number;
  label?: string;
  quiet?: boolean;
};

export type Board = {
  id: string;
  width: number;
  height: number;
  nodes: BoardNode[];
  zones?: BoardZone[];
  edges: BoardEdge[];
};

export type Hop = {
  edge: string;
  label?: string;
  back?: boolean;
  together?: boolean;
};

export type NodeState = "waiting" | "running" | "done" | "skipped" | "failed";

export type StoryStep = {
  title: string;
  text: string;
  why?: string;
  file?: string;
  hops?: Hop[];
  active?: string[];
  focus?: "all" | string[];
  states?: Record<string, NodeState>;
  lanes?: number;
  chips?: string[];
};

export type Story = {
  id: string;
  title: string;
  board: string;
  steps: StoryStep[];
};

export type Point = { x: number; y: number };

export type Stroke = { d: string; stroke: string; width: number };

export type NodeSketch = BoardNode & { fill: Stroke[]; outline: Stroke[] };

export type EdgeSketch = BoardEdge & {
  path: string;
  lines: Stroke[];
  head: string;
  ends: [Point, Point];
  middle: Point;
};

export type ZoneSketch = BoardZone & { outline: Stroke[] };

export type BoardSketch = {
  id: string;
  width: number;
  height: number;
  nodes: NodeSketch[];
  edges: EdgeSketch[];
  zones: ZoneSketch[];
};
