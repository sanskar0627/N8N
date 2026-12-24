import type { Branch } from "@/features/executions/lib/branches";
import type { NodeRunStatus } from "@/features/executions/lib/run-state";
import type { ExecutionStatus } from "@/generated/prisma/enums";

const COLUMN_GAP = 200;
const ROW_GAP = 160;

export type BoardStep = {
  id: string;
  icon: string;
  label: string;
  isTrigger: boolean;
  x: number;
  y: number;
  status: NodeRunStatus | null;
  note: string;
};

export type BoardEdge = {
  id: string;
  source: string;
  target: string;
  branch: Branch | null;
};

export type BoardRun = {
  id: string;
  status: ExecutionStatus;
  startedAt: Date;
  error: string | null;
};

export type Board = {
  id: string;
  name: string;
  updatedAt: Date;
  steps: BoardStep[];
  edges: BoardEdge[];
  run: BoardRun | null;
  result: { label: string; text: string } | null;
  setup: string | null;
  start: { triggerId?: string } | null;
};

export type ExampleBoard = Pick<Board, "id" | "name" | "steps" | "edges"> & {
  benefit: string;
  needs: string[];
};

export const STEP_SIZE = 60;
const LABEL_HEIGHT = 58;
const ROW_HEIGHT = { roomy: 136, tight: 124 };
const NARROW_COLUMN = 112;
const WIDE_COLUMN = 190;

export const layOutBoard = (steps: readonly BoardStep[]) => {
  const left = Math.min(...steps.map(({ x }) => x));
  const top = Math.min(...steps.map(({ y }) => y));
  const columns =
    (Math.max(...steps.map(({ x }) => x)) - left) / COLUMN_GAP + 1;
  const rows = (Math.max(...steps.map(({ y }) => y)) - top) / ROW_GAP;
  const rowHeight = rows > 1.5 ? ROW_HEIGHT.tight : ROW_HEIGHT.roomy;

  return {
    height: Math.round(rows * rowHeight) + STEP_SIZE + LABEL_HEIGHT,
    minWidth: Math.round(columns * NARROW_COLUMN),
    maxWidth: Math.round(columns * WIDE_COLUMN),
    columnWidth: 100 / columns,
    places: new Map(
      steps.map(({ id, x, y }) => [
        id,
        {
          x: (((x - left) / COLUMN_GAP + 0.5) / columns) * 100,
          y: Math.round(((y - top) / ROW_GAP) * rowHeight),
        },
      ]),
    ),
  };
};

const getInterest = ({ run, setup, updatedAt }: Board) => [
  run?.status === "RUNNING" ? 1 : 0,
  setup === null && run ? 1 : 0,
  (run?.startedAt ?? updatedAt).getTime(),
];

export const pickShownBoard = (boards: readonly Board[]) =>
  [...boards].sort((a, b) => {
    const [first, second] = [getInterest(a), getInterest(b)];
    const index = first.findIndex((value, at) => value !== second[at]);
    return index === -1 ? 0 : second[index] - first[index];
  })[0];

export const findExampleOrder = ({
  steps,
  edges,
}: Pick<Board, "steps" | "edges">) => {
  const skipped = new Set<string>();
  for (const { id } of steps) {
    const incoming = edges.filter(({ target }) => target === id);
    if (
      incoming.length > 0 &&
      incoming.every(
        ({ source, branch }) => branch === "no" || skipped.has(source),
      )
    ) {
      skipped.add(id);
    }
  }
  return {
    skipped,
    order: steps.map(({ id }) => id).filter((id) => !skipped.has(id)),
  };
};
