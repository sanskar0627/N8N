import assert from "node:assert/strict";
import test from "node:test";
import { resolveTemplate } from "../src/features/executions/lib/template";
import {
  buildContextFromVariables,
  extractTemplateVariables,
} from "../src/features/executions/lib/template-variables";
import { findTemplateWarnings } from "../src/features/executions/lib/template-warnings";

test("resolves nested values without html escaping", () => {
  const result = resolveTemplate(
    "https://example.com/search?q={{request.query}}",
    { request: { query: "cats&dogs" } },
    "endpoint",
  );

  assert.equal(result, "https://example.com/search?q=cats&dogs");
});

test("serializes objects with the json helper", () => {
  const result = resolveTemplate(
    '{\n  "payload": {{json request.body}}\n}',
    { request: { body: { label: 'Tom "Boss"', active: true } } },
    "request body",
  );

  assert.deepEqual(JSON.parse(result), {
    payload: { label: 'Tom "Boss"', active: true },
  });
});

test("reports the field containing an invalid template", () => {
  assert.throws(
    () => resolveTemplate("{{unclosed", {}, "request body"),
    /Invalid template in request body/,
  );
});

test("extracts context paths and ignores helper names", () => {
  const variables = extractTemplateVariables({
    endpoint: "https://example.com/{{request.id}}",
    body: [
      "{{json request.payload}}",
      '{{lookup form.responses "Question Name"}}',
      "{{#if flags.enabled}}{{profile.name}}{{/if}}",
    ],
  });

  assert.deepEqual(variables, [
    "flags.enabled",
    "form.responses",
    "profile.name",
    "request.id",
    "request.payload",
  ]);
});

test("builds typed nested mock context safely", () => {
  const context = buildContextFromVariables({
    "request.id": "42",
    "request.payload": '{"active":true}',
    "__proto__.polluted": "true",
  });

  assert.deepEqual(context, {
    request: {
      id: 42,
      payload: { active: true },
    },
  });
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test("extracts only variables that come from the workflow", () => {
  const variables = (template: string) =>
    extractTemplateVariables({ content: template });

  assert.deepEqual(
    variables(
      "{{#each order.items}}{{name}} {{this.id}} {{@index}} {{../shop.name}} {{@root.user.id}}{{/each}}",
    ),
    ["order.items", "shop.name", "user.id"],
  );
  assert.deepEqual(
    variables(
      "{{#each items as |item|}}{{item.id}}{{/each}}{{#with a}}{{b}}{{/with}}",
    ),
    ["a", "items"],
  );
  assert.deepEqual(variables("{{#items}}{{x}}{{else}}{{none}}{{/items}}"), [
    "items",
    "none",
  ]);
  assert.deepEqual(variables("{{#if ok}}{{yes}}{{else}}{{no}}{{/if}}"), [
    "no",
    "ok",
    "yes",
  ]);
  assert.deepEqual(
    extractTemplateVariables({
      method: "GET",
      endpoint: "{{a}}",
      body: "{{b}}",
    }),
    ["a"],
  );
});

test("round-trips names with spaces and dots through the test form", () => {
  const template = "{{googleForm.responses.[What is v1.2?]}}";
  const [path] = extractTemplateVariables({ content: template });

  assert.equal(path, "googleForm.responses.[What is v1.2?]");
  assert.equal(
    resolveTemplate(template, buildContextFromVariables({ [path]: "yes" })),
    "yes",
  );
});

test("keeps values given through a parent variable", () => {
  assert.deepEqual(
    buildContextFromVariables({
      user: '{"name":"Ada"}',
      "user.name": "",
      items: '[{"id":1}]',
      "items.0.id": "2",
    }),
    { user: { name: "Ada" }, items: [{ id: 2 }] },
  );
});

test("stops templates that would block the server", () => {
  const list = Array.from({ length: 2_000 }, (_, index) => index);
  const startedAt = Date.now();
  assert.throws(
    () =>
      resolveTemplate(
        "{{#each a}}{{#each ../a}}{{#each ../../a}}{{/each}}{{/each}}{{/each}}",
        { a: list },
        "body",
      ),
    /Invalid template in body: it took too long/,
  );
  assert.ok(Date.now() - startedAt < 3_000);
  assert.throws(
    () =>
      resolveTemplate("{{#each a}}{{json ../big}}{{/each}}", {
        a: list,
        big: "x".repeat(10_000),
      }),
    /too large/,
  );
});

test("does not expose prototypes, the console or prebuilt syntax trees", () => {
  assert.equal(
    resolveTemplate("[{{a.constructor.name}}{{a.__proto__}}]", { a: {} }),
    "[]",
  );
  assert.throws(
    () => resolveTemplate("{{log a}}", { a: 1 }),
    /"log" helper is not/,
  );
  assert.throws(
    () => resolveTemplate({ type: "Program", body: [] } as never, {}),
    /Invalid template/,
  );
});

test("points out blank and unreadable variables", () => {
  const warnings = (content: string) =>
    findTemplateWarnings(
      { type: "SLACK", data: { variableName: "msg", content } },
      { api: { data: { id: 1, tags: ["a"], none: null } } },
    );

  assert.deepEqual(warnings("{{api.data.id}} {{api.data.none}}"), []);
  assert.deepEqual(warnings("{{#if api.missing}}{{api.missing}}{{/if}}"), []);
  assert.match(
    warnings("{{api.dta.id}}")[0],
    /msg: \{\{api\.dta\.id\}\} has no value/,
  );
  assert.match(warnings("{{api.data}}")[0], /Use \{\{json api\.data\}\}/);
});

test("allows a variable right before a closing JSON brace", () => {
  const template = '{"a":{"id":{{json order.id}}}}';
  assert.deepEqual(
    JSON.parse(resolveTemplate(template, { order: { id: 7 } })),
    { a: { id: 7 } },
  );
  assert.deepEqual(extractTemplateVariables({ content: template }), [
    "order.id",
  ]);
  assert.equal(resolveTemplate("{{{a}}}", { a: "<b>" }), "<b>");
});
