import assert from "node:assert/strict";
import test from "node:test";
import { getStepResults } from "../src/features/executions/lib/step-results";
import {
  getMainValue,
  summarizeStepValue,
  withoutStepPrefix,
} from "../src/features/executions/lib/step-summary";
import { NodeType } from "../src/generated/prisma/enums";

const nodes = [
  { id: "s", type: NodeType.SLACK, data: { variableName: "sent" } },
  { id: "g", type: NodeType.GEMINI, data: { variableName: "text" } },
  { id: "t", type: NodeType.GOOGLE_FORM_TRIGGER, data: {} },
  { id: "m", type: NodeType.MANUAL_TRIGGER, data: {} },
];
const links = [
  { fromNodeId: "t", toNodeId: "g" },
  { fromNodeId: "m", toNodeId: "g" },
  { fromNodeId: "g", toNodeId: "s" },
];
const googleForm = { formTitle: "F" };
const text = { geminiResponse: "Hello" };

const read = (
  output: Record<string, unknown>,
  status: "SUCCESS" | "FAILED",
  isWorkflowChanged = false,
) =>
  getStepResults(nodes, links, { status, output, isWorkflowChanged }).map(
    (step) => `${step.key}:${step.status}`,
  );

test("lists steps in the order they ran, from the trigger that started", () => {
  const sent = { slackMessageContent: "Hello" };
  assert.deepEqual(read({ sent, text, googleForm }, "SUCCESS"), [
    "t:done",
    "g:done",
    "s:done",
  ]);
  assert.deepEqual(read({ sent, text }, "SUCCESS"), [
    "m:done",
    "g:done",
    "s:done",
  ]);
});

test("points at the step that failed", () => {
  assert.deepEqual(read({ googleForm }, "FAILED"), [
    "t:done",
    "g:failed",
    "s:skipped",
  ]);
});

test("tells a skipped path from a step that never got its turn", () => {
  const graph = [
    { id: "m", type: NodeType.MANUAL_TRIGGER, data: {} },
    { id: "c", type: NodeType.CONDITION, data: { variableName: "c" } },
    { id: "y", type: NodeType.SLACK, data: { variableName: "y" } },
    { id: "n", type: NodeType.EMAIL, data: { variableName: "n" } },
  ];
  const connections = [
    { fromNodeId: "m", toNodeId: "c" },
    { fromNodeId: "c", toNodeId: "y", fromOutput: "yes" },
    { fromNodeId: "c", toNodeId: "n", fromOutput: "no" },
  ];
  const answer = { result: false, matched: "no" };
  const results = getStepResults(graph, connections, {
    status: "FAILED",
    output: { c: answer, _skipped: ["y"] },
    isWorkflowChanged: false,
  });
  assert.deepEqual(
    Object.fromEntries(results.map(({ key, status }) => [key, status])),
    { m: "done", c: "done", y: "other_path", n: "failed" },
  );
  assert.equal(
    summarizeStepValue(NodeType.CONDITION, answer),
    "The answer was No",
  );
});

test("doesn't guess once the workflow has changed", () => {
  assert.deepEqual(read({ googleForm, old: 1 }, "FAILED", true), [
    "t:done",
    "g:unknown",
    "s:unknown",
    "removed-old:done",
  ]);
  assert.deepEqual(
    getStepResults([], [], {
      status: "SUCCESS",
      output: { _warnings: ["x"] },
      isWorkflowChanged: true,
    }),
    [],
  );
});

test("sums up what a step returned", () => {
  const http = (data: unknown) => ({ status: 200, httpResponse: { data } });
  assert.equal(getMainValue(NodeType.GEMINI, text), "Hello");
  assert.equal(summarizeStepValue(NodeType.GEMINI, text), "Hello");
  assert.equal(
    summarizeStepValue(
      NodeType.HTTP_REQUEST,
      http({ base: "USD", rates: { EUR: 0.9 } }),
    ),
    "Answered with status 200: base USD, EUR 0.9",
  );
  assert.equal(
    summarizeStepValue(
      NodeType.HTTP_REQUEST,
      http("<html><title>Example</title></html>"),
    ),
    'Answered with status 200: Page "Example"',
  );
  assert.equal(summarizeStepValue(null, [1, 2]), "2 items");
  assert.equal(summarizeStepValue(null, null), "Empty");
  assert.equal(withoutStepPrefix("Slack Node: Gone"), "Gone");
  assert.equal(withoutStepPrefix("HTTP Request step: Gone"), "Gone");
});

test("trigger results are summed up in the words people care about", () => {
  assert.equal(
    summarizeStepValue(NodeType.STRIPE_TRIGGER, {
      raw: { id: "cs_1", object: "checkout.session" },
      amount: 1200,
      currency: "usd",
      eventType: "checkout.session.completed",
    }),
    "checkout.session.completed, 1200 usd",
  );
  assert.equal(
    summarizeStepValue(NodeType.GOOGLE_FORM_TRIGGER, {
      raw: {},
      responses: { Name: "Ada", Message: "Hi" },
    }),
    "Name Ada, Message Hi",
  );
  assert.deepEqual(
    Object.keys(
      getMainValue(NodeType.GITHUB_TRIGGER, { raw: {}, title: "A" }) as object,
    ),
    ["title", "raw"],
  );
});
