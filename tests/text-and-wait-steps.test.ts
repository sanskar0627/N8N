import assert from "node:assert/strict";
import test from "node:test";
import { createEdge } from "../src/features/editor/lib/graph";
import {
  getNodeSummary,
  getSetupProblem,
} from "../src/features/editor/lib/node-catalog";
import { getTemplateProblem } from "../src/features/editor/lib/template-checks";
import {
  getNodeUnknownVariables,
  getUpstreamVariables,
  renameVariableInData,
} from "../src/features/editor/lib/variables";
import {
  setDataFormSchema,
  toSetData,
} from "../src/features/executions/components/set-data/schema";
import { waitExecutor } from "../src/features/executions/components/wait/executor";
import { waitFormSchema } from "../src/features/executions/components/wait/schema";
import { runNode } from "../src/features/executions/lib/run-node";
import { orderWrittenValues } from "../src/features/executions/lib/step-results";
import {
  getMainValue,
  summarizeStepValue,
} from "../src/features/executions/lib/step-summary";
import { resolveTemplate } from "../src/features/executions/lib/template";
import { copyNodeData } from "../src/features/workflows/server/graph";
import { NodeType } from "../src/generated/prisma/enums";

const run = (
  type: NodeType,
  data: Record<string, unknown>,
  context: Record<string, unknown> = {},
  timeoutMs?: number,
) =>
  runNode({
    node: { id: "n", type, data: { variableName: "out", ...data } },
    workflowId: "w",
    userId: "u",
    context,
    timeoutMs,
  });

const values = {
  mode: "fields",
  fields: [
    { name: "City", value: "{{place.city}}" },
    { name: "Feels like", value: "{{place.temp}} degrees" },
    { name: "this", value: "1" },
  ],
};

test("Write text puts earlier results into one text", async () => {
  const output = await run(
    NodeType.SET_DATA,
    { mode: "text", content: "In {{place.city}}\n{{#if place.wet}}wet{{/if}}" },
    { place: { city: "Pune", wet: true } },
  );
  assert.deepEqual(output.out, { text: "In Pune\nwet" });
  assert.equal(getMainValue(NodeType.SET_DATA, output.out), "In Pune\nwet");
  assert.deepEqual(output.place, { city: "Pune", wet: true });
});

test("Write text can hold named values that later steps read one by one", async () => {
  const context = await run(NodeType.SET_DATA, values, {
    place: { city: "Pune", temp: 31 },
  });
  assert.deepEqual(context.out, {
    City: "Pune",
    "Feels like": "31 degrees",
    this: "1",
  });
  assert.equal(
    summarizeStepValue(NodeType.SET_DATA, context.out),
    "City Pune, Feels like 31 degrees, this 1",
  );
  assert.equal(
    getMainValue(NodeType.SET_DATA, { text: "a", City: "b" }) instanceof Object,
    true,
  );

  const nodes = [
    {
      id: "a",
      type: NodeType.SET_DATA,
      position: { x: 0, y: 0 },
      data: { variableName: "out", ...values },
    },
    {
      id: "b",
      type: NodeType.SLACK,
      position: { x: 0, y: 0 },
      data: { content: "{{out.[Feels like]}} {{nope.x}}" },
    },
  ];
  const [group] = getUpstreamVariables("b", nodes, [createEdge("a", "b")]);
  const tokens = group.variables.map(({ token }) => token);
  assert.deepEqual(tokens, [
    "{{out.City}}",
    "{{out.[Feels like]}}",
    "{{out.[this]}}",
    "{{json out}}",
  ]);
  assert.deepEqual(
    tokens.slice(0, 3).map((token) => resolveTemplate(token, context)),
    ["Pune", "31 degrees", "1"],
  );
  for (const token of tokens) assert.equal(getTemplateProblem(token), null);
  assert.deepEqual(
    getNodeUnknownVariables(nodes[1], nodes, [createEdge("a", "b")]),
    ["nope"],
  );
  assert.deepEqual(
    renameVariableInData(nodes[0].data, "place", "town")?.fields,
    values.fields.map((field) => ({
      ...field,
      value: field.value.replace("place", "town"),
    })),
  );
});

test("Write text checks names and values before saving", () => {
  const check = (changes: Record<string, unknown>) =>
    setDataFormSchema
      .safeParse({
        variableName: "note",
        mode: "fields",
        content: "",
        fields: [],
        ...changes,
      })
      .error?.issues.map(({ path }) => path.join("."));
  assert.deepEqual(check({}), ["fields"]);
  assert.deepEqual(check({ mode: "text" }), ["content"]);
  assert.deepEqual(
    check({
      fields: [
        { name: "a", value: "1" },
        { name: "a", value: "" },
        { name: "b[0]", value: "{{x" },
        { name: "__proto__", value: "1" },
      ],
    }),
    [
      "fields.1.name",
      "fields.1.value",
      "fields.2.name",
      "fields.2.value",
      "fields.3.name",
    ],
  );
  assert.deepEqual(
    toSetData({
      variableName: "note",
      mode: "text",
      content: "Hi",
      fields: [{ name: "a", value: "{{old}}" }],
    }),
    { variableName: "note", mode: "text", content: "Hi", fields: [] },
  );
  assert.equal(getSetupProblem(NodeType.SET_DATA, {}), "Write some text");
  assert.equal(
    getSetupProblem(NodeType.SET_DATA, { ...values, variableName: "x" }),
    null,
  );
  assert.equal(
    getNodeSummary(NodeType.SET_DATA, values),
    "City, Feels like, this",
  );
  assert.equal(
    getNodeSummary(NodeType.SET_DATA, {
      content: "{{#if a.ok}}Go {{a.b}}{{else}}Stay{{/if}}",
    }),
    "Go {{a.b}}Stay",
  );
  assert.deepEqual(
    copyNodeData({ type: NodeType.SET_DATA, data: values }),
    values,
  );
});

test("Wait pauses inside the app and stops when the run is stopped", async () => {
  const startedAt = Date.now();
  const output = await run(NodeType.WAIT, { seconds: 1 });
  assert.ok(Date.now() - startedAt >= 990);
  assert.deepEqual(output.out, { waitedSeconds: 1 });
  assert.equal(
    summarizeStepValue(NodeType.WAIT, output.out),
    "Waited 1 second",
  );
  await assert.rejects(
    run(NodeType.WAIT, { seconds: 50 }, {}, 50),
    /took longer than/,
  );
});

test("Wait hands the pause to Inngest when it runs there", async () => {
  const sleeps: unknown[] = [];
  const step = {
    run: async (_id: string, fn: () => unknown) => await fn(),
    sleep: async (...args: unknown[]) => {
      sleeps.push(args);
    },
  };
  const startedAt = Date.now();
  await runNode({
    node: {
      id: "n",
      type: NodeType.WAIT,
      data: { variableName: "out", seconds: 50 },
    },
    workflowId: "w",
    userId: "u",
    context: {},
    step: step as never,
  });
  assert.deepEqual(sleeps, [["wait:n", 50_000]]);
  assert.ok(Date.now() - startedAt < 1_000);
});

test("Wait only takes 1 to 50 whole seconds", async () => {
  for (const seconds of [0, 51, 1.5, -1, "5", Number.NaN, undefined]) {
    const data = { variableName: "wait", seconds };
    assert.equal(
      getSetupProblem(NodeType.WAIT, data),
      "Choose how long to wait",
    );
    assert.equal(waitFormSchema.safeParse(data).success, false);
    await assert.rejects(
      waitExecutor({ data, nodeId: "n", context: {}, step: {} } as never),
      /from 1 to 50 seconds/,
    );
  }
  assert.equal(getNodeSummary(NodeType.WAIT, { seconds: 1 }), "1 second");
});

test("written values keep the order they were written in", () => {
  const nodes = [
    {
      id: "n",
      type: NodeType.SET_DATA,
      data: { variableName: "out", ...values },
    },
    { id: "m", type: NodeType.SLACK, data: { variableName: "sent" } },
  ];
  const stored = {
    out: { this: "1", City: "Pune", extra: "x", "Feels like": "31" },
    sent: { b: 1, a: 2 },
  };
  const ordered = orderWrittenValues(stored, nodes) as typeof stored;
  assert.deepEqual(ordered, stored);
  assert.deepEqual(Object.keys(ordered.out), [
    "City",
    "Feels like",
    "this",
    "extra",
  ]);
  assert.equal(orderWrittenValues(null, nodes), null);
});
