import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanEdges,
  findGraphProblem,
  mergeStoredNodeData,
  nodesSchema,
  workflowNameSchema,
} from "../src/features/workflows/server/graph";
import { NodeType } from "../src/generated/prisma/enums";

const node = (id: string, type: string, data = {}) => ({
  id,
  type,
  position: { x: 0, y: 0 },
  data,
});
const protect = (secret: string) => `protected:${secret}`;

test("accepts an ordinary canvas", () => {
  assert.equal(
    findGraphProblem([
      node("a", NodeType.MANUAL_TRIGGER),
      node("b", NodeType.HTTP_REQUEST, { variableName: "todo" }),
    ]),
    null,
  );
});

test("names the problem with a canvas that cannot be saved", () => {
  const problem = (...nodes: ReturnType<typeof node>[]) =>
    findGraphProblem(nodes) ?? "";

  assert.match(problem(), /no nodes/);
  assert.match(problem(node("a", "toString")), /Invalid node type/);
  assert.match(
    problem(
      node("a", NodeType.MANUAL_TRIGGER),
      node("a", NodeType.MANUAL_TRIGGER),
    ),
    /share the same id/,
  );
  assert.match(
    problem(node("a", NodeType.HTTP_REQUEST, { variableName: "9 lives" })),
    /must start with a letter/,
  );
  assert.match(
    problem(
      node("a", NodeType.HTTP_REQUEST, { variableName: "x" }),
      node("b", NodeType.HTTP_REQUEST, { variableName: "x" }),
    ),
    /Duplicates: x/,
  );
  assert.match(
    problem(node("a", NodeType.GEMINI, { userPrompt: "x".repeat(300_000) })),
    /too much text/,
  );
});

test("rejects text Postgres cannot store but keeps look-alikes", () => {
  const withText = (text: string) =>
    findGraphProblem([node("a", NodeType.HTTP_REQUEST, { body: text })]);

  assert.match(withText("a\0b") ?? "", /cannot be saved/);
  assert.match(withText("\ud83d") ?? "", /cannot be saved/);
  assert.match(withText("\\\0") ?? "", /cannot be saved/);
  assert.equal(withText("\\u0000 written out, and an emoji 😀"), null);
});

test("drops duplicate connections and ones to nodes outside the canvas", () => {
  const nodes = [
    node("a", NodeType.MANUAL_TRIGGER),
    node("b", NodeType.HTTP_REQUEST),
  ];
  assert.deepEqual(
    cleanEdges(nodes, [
      { source: "a", target: "b" },
      { source: "a", target: "b", sourceHandle: "main", targetHandle: null },
      { source: "a", target: "someone-elses-node" },
    ]),
    [{ fromNodeId: "a", toNodeId: "b", fromOutput: "main", toInput: "main" }],
  );
});

test("carries a stored secret over a save", () => {
  assert.deepEqual(
    mergeStoredNodeData(
      { type: NodeType.GEMINI, data: { userPrompt: "hi", apiKey: "forged" } },
      { type: NodeType.GEMINI, data: { apiKey: "stored" } },
      protect,
    ),
    { userPrompt: "hi", apiKey: "protected:stored" },
  );
});

test("never hands one service's key to another when a node changes type", () => {
  assert.deepEqual(
    mergeStoredNodeData(
      { type: NodeType.ANTHROPIC, data: {} },
      { type: NodeType.GEMINI, data: { apiKey: "gemini-key" } },
      protect,
    ),
    {},
  );
});

test("a chosen credential replaces the inline key", () => {
  assert.deepEqual(
    mergeStoredNodeData(
      { type: NodeType.SLACK, data: { credentialId: "cred" } },
      { type: NodeType.SLACK, data: { webhookUrl: "https://old" } },
      protect,
    ),
    { credentialId: "cred" },
  );
});

test("a stale canvas does not undo the Stripe trigger's settings", () => {
  assert.deepEqual(
    mergeStoredNodeData(
      {
        type: NodeType.STRIPE_TRIGGER,
        data: { allowedEventTypes: ["old.event"] },
      },
      {
        type: NodeType.STRIPE_TRIGGER,
        data: { webhookSecret: "whsec", allowedEventTypes: ["new.event"] },
      },
      protect,
    ),
    { webhookSecret: "protected:whsec", allowedEventTypes: ["new.event"] },
  );
});

test("bounds names, positions and node counts", () => {
  assert.equal(workflowNameSchema.parse("  My flow "), "My flow");
  assert.equal(workflowNameSchema.safeParse("   ").success, false);
  assert.equal(workflowNameSchema.safeParse("x".repeat(101)).success, false);

  const at = (x: number) => [
    { id: "a", type: "INITIAL", position: { x, y: 0 } },
  ];
  assert.equal(nodesSchema.safeParse(at(-250.5)).success, true);
  assert.equal(nodesSchema.safeParse(at(Number.NaN)).success, false);
  assert.equal(nodesSchema.safeParse(at(1e308)).success, false);
  assert.equal(
    nodesSchema.safeParse(Array.from({ length: 501 }, () => at(0)[0])).success,
    false,
  );
});
