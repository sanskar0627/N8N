import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { AI_PROVIDER_IDS } from "../src/features/ai/providers";
import { boards } from "../src/features/architecture/boards";
import { compactPath } from "../src/features/architecture/lib/compact-path";
import {
  aimCamera,
  routeEdge,
} from "../src/features/architecture/lib/geometry";
import { loadBoard } from "../src/features/architecture/lib/load-board";
import {
  findActive,
  fromHash,
  getFocusArea,
  getTripArea,
  move,
  numberHops,
  timeHops,
  toHash,
} from "../src/features/architecture/lib/playback";
import { sketchBoard } from "../src/features/architecture/lib/sketch";
import { stories } from "../src/features/architecture/stories";
import { MAX_RUN_MS } from "../src/features/executions/lib/execution-store";
import { MAX_HTTP_RESPONSE_BYTES } from "../src/features/executions/lib/limited-response";
import { MAX_HELD_PER_USER } from "../src/features/executions/lib/run-data";
import { NODE_TIMEOUT_MS } from "../src/features/executions/lib/run-node";
import { MAX_STEPS_AT_ONCE } from "../src/features/executions/lib/run-steps";
import { isLoop } from "../src/features/triggers/lib/loop-guard";
import { MISSED_RUN_GRACE_MS } from "../src/features/triggers/lib/schedule-planner";
import { NodeType } from "../src/generated/prisma/enums";

const sketches = new Map(boards.map((board) => [board.id, sketchBoard(board)]));
const steps = stories.flatMap((story) =>
  story.steps.map((step) => ({ story, step })),
);

const textOf = (id: string, title: string) => {
  const step = stories
    .find((story) => story.id === id)
    ?.steps.find((candidate) => candidate.title === title);
  assert.ok(step, `${id}: ${title}`);
  return step.text;
};

test("every file shown in the drawing exists", () => {
  const files = [
    ...steps.map(({ step }) => step.file),
    ...boards.flatMap(({ nodes }) => nodes.map(({ file }) => file)),
  ];
  for (const file of files) {
    if (file) assert.ok(existsSync(file), file);
  }
});

test("every logo in the drawing exists", () => {
  for (const { nodes } of boards) {
    for (const logo of nodes.flatMap(({ logos = [] }) => logos)) {
      assert.ok(existsSync(`public/logos/${logo}.svg`), logo);
    }
  }
});

test("stories only use boxes and lines that are on their board", () => {
  for (const { story, step } of steps) {
    const board = sketches.get(story.board);
    assert.ok(board, story.board);
    const nodes = new Set(board.nodes.map(({ id }) => id));
    const edges = new Set(board.edges.map(({ id }) => id));
    for (const { edge } of step.hops ?? []) assert.ok(edges.has(edge), edge);
    const named = [
      ...(step.active ?? []),
      ...(Array.isArray(step.focus) ? step.focus : []),
      ...Object.keys(step.states ?? {}),
    ];
    for (const id of named) assert.ok(nodes.has(id), `${step.title}: ${id}`);
    const area = getFocusArea(board, step);
    assert.ok(area.w > 0 && area.h > 0);
  }
});

test("every step explains itself, and its numbers match the drawing", () => {
  for (const { story, step } of steps) {
    const name = `${story.id}: ${step.title}`;
    for (const part of [
      step.why,
      step.instead.option,
      step.instead.reason,
      step.question.ask,
      step.question.answer,
    ]) {
      assert.ok(part.length > 5, name);
    }
    assert.ok(!step.instead.option.endsWith("?"), name);
    const numbers = numberHops(step.hops ?? []);
    if (numbers.length > 0 && !step.states) {
      assert.equal(step.moves?.length, numbers.at(-1), name);
    } else if (!step.states) assert.equal(step.moves, undefined, name);
  }
  const [system] = boards;
  for (const { id, choice } of system.nodes) assert.ok(choice, id);
});

test("the first story adds pieces and never takes one away", () => {
  const [{ steps: building }] = stories;
  const known = new Set(
    boards[0].nodes
      .map(({ id }) => id)
      .concat((boards[0].zones ?? []).map(({ id }) => id)),
  );
  let before: string[] = [];
  for (const { shown, title } of building) {
    assert.ok(shown && shown.length > before.length, title);
    for (const id of before) assert.ok(shown.includes(id), `${title}: ${id}`);
    for (const id of shown) assert.ok(known.has(id), id);
    before = shown;
  }
  assert.deepEqual([...before].sort(), [...known].sort());
});

test("step titles and packets are unique inside a story step", () => {
  for (const { title, steps: own } of stories) {
    assert.equal(
      new Set(own.map((step) => step.title)).size,
      own.length,
      title,
    );
  }
  for (const { step } of steps) {
    const keys = (step.hops ?? []).map(({ edge }) => edge);
    assert.equal(new Set(keys).size, keys.length, step.title);
  }
});

test("the numbers in the stories are the numbers in the code", () => {
  assert.equal(MAX_STEPS_AT_ONCE, 5);
  assert.match(textOf("engine", "Start everything that is ready"), /Up to 5/);
  assert.equal(NODE_TIMEOUT_MS, 60_000);
  assert.equal(MAX_RUN_MS, 30 * 60_000);
  assert.equal(MAX_HTTP_RESPONSE_BYTES, 1_048_576);
  assert.match(
    textOf("trouble", "Nothing runs forever"),
    /60 seconds .* 30 minutes.* 1 MB/,
  );
  assert.equal(MAX_HELD_PER_USER, 128 * 1_048_576);
  assert.match(textOf("trouble", "One person can't take it all"), /128 MB/);
  assert.equal(MISSED_RUN_GRACE_MS, 15 * 60_000);
  assert.match(textOf("schedule", "Asleep at 8:00?"), /15 minutes/);
  assert.equal(isLoop(5), false);
  assert.equal(isLoop(6), true);
  assert.match(textOf("webhook", "No endless circles"), /After 5 jumps/);
  assert.ok(Object.keys(NodeType).length > 30);
  assert.equal(AI_PROVIDER_IDS.length, 8);
});

test("a camera shows its whole area", () => {
  const view = { width: 1000, height: 600 };
  const area = { x: 200, y: 100, w: 900, h: 300 };
  const { x, y, scale } = aimCamera(area, view, 1.25);
  assert.ok(area.x * scale + x >= 0);
  assert.ok((area.x + area.w) * scale + x <= view.width);
  assert.ok(area.y * scale + y >= 0);
  assert.ok((area.y + area.h) * scale + y <= view.height);
  assert.equal(aimCamera({ ...area, w: 10, h: 10 }, view, 1.25).scale, 1.25);
});

test("packets leave one after another unless they go together", () => {
  const { timed, total } = timeHops(
    [{ edge: "a" }, { edge: "b", together: true }, { edge: "c" }],
    (edge) => (edge === "b" ? 5_000 : 330),
  );
  assert.equal(timed[0].start, timed[1].start);
  assert.equal(timed[2].start, timed[1].end);
  assert.ok(total > timed[2].end);
});

test("the camera takes packets that leave together into one picture", () => {
  const board = sketches.get("system");
  assert.ok(board);
  const hops = [
    { edge: "ask" },
    { edge: "steps-ai" },
    { edge: "steps-services", together: true },
  ];
  const boxes = (ids: string[]) =>
    board.nodes.filter(({ id }) => ids.includes(id));
  const width = (ids: string[]) =>
    Math.max(...boxes(ids).map(({ x, w }) => x + w)) -
    Math.min(...boxes(ids).map(({ x }) => x));
  assert.equal(getTripArea(board, hops, 0)?.w, width(["browser", "caddy"]));
  for (const latest of [1, 2]) {
    const area = getTripArea(board, hops, latest);
    assert.equal(area?.w, width(["steps", "ai", "services"]));
    assert.ok((area?.h ?? 0) > 150);
  }
});

test("next and back walk through all stories and stop at the ends", () => {
  let place = { story: 0, step: 0 };
  assert.deepEqual(move(stories, place, -1), place);
  for (let count = 1; count < steps.length; count++) {
    const next = move(stories, place, 1);
    assert.deepEqual(move(stories, next, -1), place);
    place = next;
  }
  assert.deepEqual(move(stories, place, 1), place);
});

test("a link opens the same step again", () => {
  const place = { story: 2, step: 3 };
  assert.deepEqual(fromHash(stories, toHash(stories, place)), place);
  assert.deepEqual(fromHash(stories, "#engine"), { story: 4, step: 0 });
  assert.deepEqual(fromHash(stories, "#engine-99"), { story: 4, step: 0 });
  assert.equal(fromHash(stories, "#nothing"), null);
});

test("everything is lit when a step points at nothing", () => {
  const board = sketches.get("system");
  assert.ok(board);
  assert.equal(findActive(board, { title: "" }).isLit("db"), true);
  assert.equal(findActive(board, stories[0].steps[1]).isLit("db"), false);
});

test("a line to an unknown box is refused", () => {
  assert.throws(() =>
    routeEdge(boards[0], {
      id: "x",
      from: ["nowhere", "left"],
      to: ["db", "left"],
    }),
  );
});

test("short paths draw the same line", () => {
  assert.equal(
    compactPath("M10.04 20 C11.5 19.96, 12 18.2, 13 18 M0.3 -2 L5 5 L4 4.5"),
    "m10 20c1.5 0 2-1.8 3-2m-12.7-20l4.7 7-1-.5",
  );
  assert.throws(() => compactPath("A1 2"));
});

test("a board that failed to load is asked for again", async (context) => {
  const answers = [
    new Response(null, { status: 500 }),
    Response.json({ id: "data" }),
  ];
  const request = context.mock.method(globalThis, "fetch", async () =>
    answers.shift(),
  );
  await assert.rejects(loadBoard("data"));
  assert.equal((await loadBoard("data")).id, "data");
  assert.equal((await loadBoard("data")).id, "data");
  assert.equal(request.mock.callCount(), 2);
});
