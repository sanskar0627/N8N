import assert from "node:assert/strict";
import test from "node:test";
import type { Edge, Node } from "@xyflow/react";
import {
  createPlaceholderNode,
  getCanvasFingerprint,
  normalizeCanvas,
} from "../src/features/editor/lib/canvas-snapshot";
import {
  createEdge,
  getConnectionProblem,
  getRunBlocker,
  SOURCE_HANDLE,
  TARGET_HANDLE,
} from "../src/features/editor/lib/graph";
import {
  emptyHistory,
  recordHistory,
  redoHistory,
  undoHistory,
} from "../src/features/editor/lib/history";
import {
  getSetupProblem,
  nodeDefinitions,
  suggestVariableName,
} from "../src/features/editor/lib/node-catalog";
import { getNodeHints } from "../src/features/editor/lib/node-hints";
import {
  COLUMN_GAP,
  getPositionAfter,
  pickAnchor,
  planTrigger,
} from "../src/features/editor/lib/placement";
import { NodeType } from "../src/generated/prisma/enums";

const node = (
  id: string,
  type: string,
  x = 0,
  y = 0,
  data: Record<string, unknown> = {},
): Node => ({ id, type, position: { x, y }, data });

const http = { endpoint: "https://a.dev", method: "GET", variableName: "a" };
const chain = [
  node("t", NodeType.MANUAL_TRIGGER),
  node("a", NodeType.HTTP_REQUEST, 200, 0, http),
  node("b", NodeType.SLACK, 400, 0, {
    content: "{{a.status}}",
    variableName: "b",
  }),
];
const links = [createEdge("t", "a"), createEdge("a", "b")];

test("every step type the canvas supports is in the catalog", () => {
  assert.deepEqual(
    nodeDefinitions.map((definition) => definition.type).sort(),
    Object.values(NodeType)
      .filter((type) => type !== NodeType.INITIAL)
      .sort(),
  );
});

test("refuses connections that a run could not follow", () => {
  const check = (source: string, target: string) =>
    getConnectionProblem({ source, target }, chain, links);

  assert.match(check("a", "a") ?? "", /itself/);
  assert.match(check("b", "a") ?? "", /loop/);
  assert.match(check("b", "t") ?? "", /Triggers/);
  assert.match(check("a", "b") ?? "", /already/);
  assert.match(check("a", "gone") ?? "", /two steps/);
  assert.equal(check("t", "b"), null);
});

test("explains why a manual run can't start", () => {
  assert.match(getRunBlocker([chain[1]], [])?.message ?? "", /manual trigger/);
  assert.match(getRunBlocker(chain, [])?.message ?? "", /Connect/);
  const unset = [chain[0], node("a", NodeType.HTTP_REQUEST)];
  assert.deepEqual(getRunBlocker(unset, links), {
    message: "HTTP Request isn't ready: add a URL",
    nodeId: "a",
  });
  assert.equal(getRunBlocker(chain, links), null);
  assert.equal(
    getRunBlocker([...chain, node("x", NodeType.GEMINI)], links),
    null,
  );
});

test("new steps follow the selected or last step without overlapping", () => {
  assert.equal(pickAnchor(chain, links)?.id, "b");
  const selected = chain.map((item) => ({
    ...item,
    selected: item.id === "a",
  }));
  assert.equal(pickAnchor(selected, links)?.id, "a");
  assert.equal(pickAnchor([], []), undefined);

  assert.deepEqual(getPositionAfter(chain[2], chain), {
    x: 400 + COLUMN_GAP,
    y: 0,
  });
  const branch = getPositionAfter(chain[0], chain);
  assert.equal(branch.x, 200);
  assert.notEqual(branch.y, 0);
});

test("a trigger added late starts the steps that are already there", () => {
  assert.deepEqual(planTrigger([], []), { position: { x: 0, y: 0 } });
  const actions = chain.slice(1);
  assert.deepEqual(planTrigger(actions, [links[1]]), {
    position: { x: 0, y: 0 },
    targetId: "a",
  });
  assert.equal(planTrigger(chain, links).targetId, "a");
});

test("a canvas never ends up without a way to start", () => {
  const empty = normalizeCanvas("w1", { nodes: [], edges: links });
  assert.deepEqual(empty, { nodes: [createPlaceholderNode("w1")], edges: [] });

  const mixed = normalizeCanvas("w1", {
    nodes: [node("i", NodeType.INITIAL), ...chain],
    edges: links,
  });
  assert.deepEqual(
    mixed.nodes.map((item) => item.id),
    ["t", "a", "b"],
  );
});

test("older connections are drawn, and broken ones are dropped", () => {
  const stored: Edge[] = [
    {
      id: "1",
      source: "t",
      target: "a",
      sourceHandle: "main",
      targetHandle: "main",
    },
    { id: "2", source: "t", target: "a" },
    { id: "3", source: "a", target: "gone" },
  ];
  const { edges } = normalizeCanvas("w1", { nodes: chain, edges: stored });
  assert.equal(edges.length, 1);
  assert.equal(edges[0].sourceHandle, SOURCE_HANDLE);
  assert.equal(edges[0].targetHandle, TARGET_HANDLE);
});

test("only changes that would be saved count as unsaved", () => {
  const saved = getCanvasFingerprint({ nodes: chain, edges: links });
  const same = {
    nodes: [...chain].reverse().map((item) => ({
      ...item,
      selected: true,
      measured: { width: 60, height: 60 },
      data: Object.fromEntries(Object.entries(item.data).reverse()),
    })),
    edges: [...links].reverse(),
  };
  assert.equal(getCanvasFingerprint(same), saved);

  const moved = chain.map((item) =>
    item.id === "a" ? { ...item, position: { x: 220, y: 0 } } : item,
  );
  assert.notEqual(getCanvasFingerprint({ nodes: moved, edges: links }), saved);
  assert.equal(
    getCanvasFingerprint({ nodes: moved, edges: links }, { positions: false }),
    getCanvasFingerprint({ nodes: chain, edges: links }, { positions: false }),
  );
  assert.notEqual(getCanvasFingerprint({ nodes: chain, edges: [] }), saved);
});

test("undo and redo walk through changes, grouping repeated nudges", () => {
  let history = recordHistory(emptyHistory<number>(), 1);
  history = recordHistory(history, 2, "nudge");
  history = recordHistory(history, 3, "nudge");

  const back = undoHistory(history, 4);
  assert.equal(back?.state, 2);
  const start = undoHistory(back?.history ?? history, 2);
  assert.equal(start?.state, 1);
  assert.equal(undoHistory(start?.history ?? history, 1), null);
  const forward = redoHistory(start?.history ?? history, 1);
  assert.equal(forward?.state, 2);
  assert.equal(recordHistory(forward?.history ?? history, 9).future.length, 0);
});

test("suggests variable names that are free", () => {
  assert.equal(suggestVariableName("a", []), "a");
  assert.equal(suggestVariableName("a", ["a", "a2"]), "a3");
  assert.equal(suggestVariableName("a2", ["a", "a2"]), "a3");
});

test("says what each step still needs", () => {
  assert.equal(getSetupProblem(NodeType.HTTP_REQUEST, {}), "Add a URL");
  assert.equal(getSetupProblem(NodeType.MANUAL_TRIGGER, {}), null);
  assert.equal(
    getSetupProblem(NodeType.GEMINI, { userPrompt: "Hi", variableName: "g" }),
    null,
  );

  assert.deepEqual(getNodeHints(chain, links), {});
  assert.equal(getNodeHints(chain, [links[0]]).b.tone, "muted");
  const renamed = [
    chain[0],
    node("a", NodeType.HTTP_REQUEST, 200, 0, { ...http, variableName: "z" }),
    chain[2],
  ];
  assert.match(getNodeHints(renamed, links).b.message, /"a"/);
});
