import assert from "node:assert/strict";
import test from "node:test";
import { createEdge } from "../src/features/editor/lib/graph";
import {
  getJsonTemplateProblem,
  getTemplateProblem,
  getTemplateRoots,
  getUrlTemplateProblem,
  renameTemplateVariable,
} from "../src/features/editor/lib/template-checks";
import {
  getUnknownVariables,
  getUpstreamVariables,
  renameVariableInData,
} from "../src/features/editor/lib/variables";
import {
  httpRequestFormSchema,
  toHttpRequestData,
} from "../src/features/executions/components/http-request/schema";
import {
  formatTestOutput,
  truncateForDisplay,
} from "../src/features/executions/lib/test-output";
import {
  getEventTypesProblem,
  parseEventTypes,
} from "../src/features/triggers/components/stripe-trigger/event-types";
import { NodeType } from "../src/generated/prisma/enums";

test("finds the variables a template reads", () => {
  assert.deepEqual(
    getTemplateRoots(
      '{{a.b}} {{json c}} {{lookup d.e "Not this"}} {{{f}}} {{! g }}',
    ),
    ["a", "c", "d", "f"],
  );
  assert.deepEqual(getTemplateRoots("{{#each a.items}}{{name}}{{/each}}"), []);
});

test("catches template mistakes before a run does", () => {
  assert.equal(getTemplateProblem("Hi {{name}} and {{json a.b}}"), null);
  assert.match(getTemplateProblem("Hi {{name") ?? "", /closing/);
  assert.match(getTemplateProblem("{{ }}") ?? "", /empty/);
  assert.match(getTemplateProblem("{{my name}}") ?? "", /spaces/);
});

test("validates JSON around templates", () => {
  for (const body of [
    "",
    '{"a": "Hi {{name}}", "b": {{json c}}, "d": [1, {{e}}]}',
    '{"a": "say \\"{{lookup b "c d"}}\\""}',
    "{{json everything}}",
  ]) {
    assert.equal(getJsonTemplateProblem(body), null, body);
  }
  assert.match(getJsonTemplateProblem('{"a": }') ?? "", /valid JSON/);
  assert.match(getJsonTemplateProblem("{'a': 1}") ?? "", /valid JSON/);
});

test("validates URLs that may hold templates", () => {
  for (const url of [
    "https://a.dev/x?y=1",
    "http://a.dev/{{b.c}}",
    "https://{{host}}/x",
    "{{url}}/x",
  ]) {
    assert.equal(getUrlTemplateProblem(url), null, url);
  }
  assert.match(getUrlTemplateProblem("a.dev") ?? "", /https/);
  assert.match(getUrlTemplateProblem("ftp://a.dev") ?? "", /https/);
  assert.match(getUrlTemplateProblem(" ") ?? "", /Enter/);
});

test("renames a variable without touching text or longer names", () => {
  assert.equal(
    renameTemplateVariable(
      'old {{old.x}} {{json old}} {{older}} {{a.old}} {{lookup old "old"}}',
      "old",
      "fresh",
    ),
    'old {{fresh.x}} {{json fresh}} {{older}} {{a.old}} {{lookup fresh "old"}}',
  );
  assert.deepEqual(
    renameVariableInData(
      { headers: [{ key: "old", value: "{{old}}" }], variableName: "old" },
      "old",
      "fresh",
    ),
    { headers: [{ key: "old", value: "{{fresh}}" }], variableName: "old" },
  );
  assert.equal(renameVariableInData({ content: "old" }, "old", "x"), null);
});

test("offers data from earlier steps only, nearest first", () => {
  const step = (id: string, type: string, variableName?: string) => ({
    id,
    type,
    position: { x: 0, y: 0 },
    data: variableName ? { variableName } : {},
  });
  const nodes = [
    step("form", NodeType.GOOGLE_FORM_TRIGGER),
    step("http", NodeType.HTTP_REQUEST, "api"),
    step("ai", NodeType.GEMINI, "summary"),
    step("later", NodeType.SLACK, "sent"),
    step("unnamed", NodeType.ANTHROPIC),
  ];
  const edges = [
    createEdge("form", "http"),
    createEdge("http", "ai"),
    createEdge("unnamed", "ai"),
    createEdge("ai", "later"),
  ];
  const groups = getUpstreamVariables("ai", nodes, edges);
  assert.deepEqual(
    groups.map((group) => group.nodeId),
    ["http", "form"],
  );
  assert.equal(groups[0].variables[0].token, "{{json api.httpResponse.data}}");
  assert.deepEqual(
    getUnknownVariables("{{api.status}} {{sent.x}} {{googleForm.y}}", groups),
    ["sent"],
  );
});

test("HTTP settings report real problems and drop blank header rows", () => {
  const values = {
    variableName: "api",
    endpoint: "https://a.dev",
    method: "GET" as const,
    body: "{broken",
    headers: [
      { key: "X-Key", value: "{{a}}" },
      { key: "", value: "" },
    ],
  };
  const parsed = httpRequestFormSchema.parse(values);
  assert.equal(toHttpRequestData(parsed).headers.length, 1);

  const result = httpRequestFormSchema.safeParse({
    ...values,
    method: "POST",
    headers: [{ key: "Bad Name", value: "" }],
  });
  assert.deepEqual(
    result.error?.issues.map((issue) => issue.path.join(".")),
    ["body", "headers.0.key", "headers.0.value"],
  );
});

test("test results show only what the step added", () => {
  assert.equal(formatTestOutput({ sample: 1, out: "done" }, "out"), "done");
  assert.equal(formatTestOutput({ a: 1 }, "out"), '{\n  "a": 1\n}');
  assert.equal(truncateForDisplay("x".repeat(30_000)).isTruncated, true);
  assert.equal(truncateForDisplay("x").isTruncated, false);
});

test("catches Stripe events that could never match", () => {
  assert.deepEqual(parseEventTypes("invoice.paid, \n charge.failed"), [
    "invoice.paid",
    "charge.failed",
  ]);
  assert.equal(getEventTypesProblem("invoice.paid"), null);
  assert.equal(getEventTypesProblem(""), null);
  assert.match(getEventTypesProblem("Invoice paid") ?? "", /Invoice/);
});
