import assert from "node:assert/strict";
import test from "node:test";
import {
  getFileSizeProblem,
  getWorkflowFileName,
  MAX_WORKFLOW_FILE_BYTES,
  toWorkflowFileText,
} from "../src/features/workflows/lib/workflow-file";
import {
  buildWorkflowFile,
  readWorkflowFile,
} from "../src/features/workflows/server/workflow-file";
import { NodeType } from "../src/generated/prisma/enums";

const position = { x: 0, y: 0 };

const file = (overrides: Record<string, unknown> = {}) => ({
  format: "m9m-workflow",
  version: 1,
  name: "Orders",
  steps: [
    { id: "start", type: "MANUAL_TRIGGER", position, data: {} },
    {
      id: "check",
      type: "CONDITION",
      position: { x: 200, y: 0 },
      data: {
        variableName: "check",
        match: "all",
        matchCase: false,
        rules: [{ value: "1", operator: "is", compare: "1" }],
      },
    },
    {
      id: "note",
      type: "SLACK",
      position: { x: 400, y: 0 },
      data: { variableName: "note", content: "Hi" },
    },
  ],
  connections: [
    { from: "start", to: "check" },
    { from: "check", to: "note", branch: "yes" },
  ],
  ...overrides,
});

const read = (value: unknown) => readWorkflowFile(JSON.stringify(value));

const withStep = (step: Record<string, unknown>) =>
  file({
    steps: [{ id: "a", position, data: {}, ...step }],
    connections: [],
  });

const refuses = (value: unknown, message: RegExp) =>
  assert.throws(
    () => (typeof value === "string" ? readWorkflowFile(value) : read(value)),
    (error: { code?: string; message: string }) => {
      assert.equal(error.code, "BAD_REQUEST");
      assert.match(error.message, message);
      return true;
    },
  );

test("a file becomes a workflow with fresh step ids", () => {
  const first = read(file());
  const second = read(file());
  assert.equal(first.name, "Orders");
  assert.equal(first.nodes.length, 3);
  assert.deepEqual(
    first.edges.map(({ sourceHandle }) => sourceHandle),
    ["source-1", "yes"],
  );
  const ids = new Set([...first.nodes, ...second.nodes].map(({ id }) => id));
  assert.equal(ids.size, 6);
  assert.equal(first.edges[1].target, first.nodes[2].id);
});

test("a download holds the steps but nothing private", () => {
  const stored = buildWorkflowFile({
    name: "Private",
    nodes: [
      { id: "db-placeholder", type: NodeType.INITIAL, position, data: {} },
      {
        id: "db-slack",
        type: NodeType.SLACK,
        position: { x: 400, y: 0 },
        data: {
          variableName: "note",
          content: "Hi",
          webhookUrl: "enc:hidden-url",
          credentialId: "cred-1",
        },
      },
      {
        id: "db-http",
        type: NodeType.HTTP_REQUEST,
        position: { x: 200, y: 0 },
        data: {
          variableName: "fetch",
          endpoint: "https://a.dev/x?api_key=hidden-query",
          keepGoing: true,
          timeoutSeconds: 10,
          headers: [{ key: "Authorization", value: "Bearer hidden-header" }],
        },
      },
      {
        id: "db-hook",
        type: NodeType.WEBHOOK_TRIGGER,
        position: { x: 0, y: 0 },
        data: {
          secret: "enc:hidden-key",
          sample: {
            receivedAt: "2026-01-01T00:00:00.000Z",
            data: { webhook: { body: "hidden-sample" } },
          },
        },
      },
      {
        id: "db-schedule",
        type: NodeType.SCHEDULE_TRIGGER,
        position: { x: 0, y: 200 },
        data: {
          schedule: {
            rule: { mode: "daily", time: "09:00" },
            timezone: "UTC",
            active: true,
            activatedAt: "2026-01-01T00:00:00.000Z",
          },
        },
      },
    ],
    connection: [
      { fromNodeId: "db-http", toNodeId: "db-slack", fromOutput: "source-1" },
      { fromNodeId: "db-hook", toNodeId: "db-http", fromOutput: "main" },
      { fromNodeId: "db-hook", toNodeId: "gone", fromOutput: "main" },
    ],
  });

  assert.deepEqual(
    stored.steps.map(({ id }) => id),
    ["webhook-trigger", "schedule-trigger", "fetch", "note"],
  );
  assert.deepEqual(stored.connections, [
    { from: "webhook-trigger", to: "fetch" },
    { from: "fetch", to: "note" },
  ]);
  assert.deepEqual(stored.steps[1].data, {
    schedule: {
      active: false,
      rule: { mode: "daily", time: "09:00" },
      timezone: "UTC",
    },
  });
  assert.doesNotMatch(
    toWorkflowFileText(stored),
    /hidden|cred-1|db-|credentialId|activatedAt/,
  );
});

test("an empty workflow has nothing to download", () => {
  assert.throws(
    () =>
      buildWorkflowFile({
        name: "Empty",
        nodes: [{ id: "a", type: NodeType.INITIAL, position, data: {} }],
        connection: [],
      }),
    /Add a step first/,
  );
});

test("downloading what was added gives the same file", () => {
  const once = read(file());
  const toFile = (workflow: typeof once) =>
    toWorkflowFileText(
      buildWorkflowFile({
        name: workflow.name,
        nodes: workflow.nodes.map((node) => ({
          ...node,
          type: node.type as string,
          data: node.data,
        })),
        connection: workflow.edges.map((edge) => ({
          fromNodeId: edge.source,
          toNodeId: edge.target,
          fromOutput: edge.sourceHandle ?? "main",
        })),
      }),
    );
  const text = toFile(once);
  assert.equal(toFile(readWorkflowFile(text)), text);

  const limited = withStep({
    type: "HTTP_REQUEST",
    data: { timeoutSeconds: 10, keepGoing: true },
  });
  const [step] = read(limited).nodes;
  assert.deepEqual(step.data, { timeoutSeconds: 10, keepGoing: true });
});

test("secrets and switches written into a file by hand are dropped", () => {
  const { nodes } = read(
    file({
      connections: [],
      steps: [
        {
          id: "s",
          type: "SCHEDULE_TRIGGER",
          position,
          data: {
            schedule: {
              rule: { mode: "minutes", every: 5 },
              timezone: "UTC",
              active: true,
            },
          },
        },
        {
          id: "bad",
          type: "SCHEDULE_TRIGGER",
          position,
          data: { schedule: { rule: "often", active: true } },
        },
        {
          id: "g",
          type: "GEMINI",
          position,
          data: { apiKey: "k", credentialId: "someone-else", userPrompt: "Hi" },
        },
        {
          id: "w",
          type: "WEBHOOK_TRIGGER",
          position,
          data: { secret: "chosen-by-attacker", sample: {} },
        },
      ],
    }),
  );
  assert.deepEqual(
    nodes.map(({ data }) => data),
    [
      {
        schedule: {
          rule: { mode: "minutes", every: 5 },
          timezone: "UTC",
          active: false,
        },
      },
      {},
      { userPrompt: "Hi" },
      {},
    ],
  );
});

test("files that are not workflows are refused in plain words", () => {
  refuses("", /empty/);
  refuses("not json", /can't be read/);
  refuses("null", /isn't an M9M workflow file/);
  refuses("[]", /isn't an M9M workflow file/);
  refuses({ nodes: [], connections: {} }, /isn't an M9M workflow file/);
  refuses(file({ version: 2 }), /newer version/);
  refuses(file({ version: "1" }), /damaged/);
  refuses(file({ name: "  " }), /Name is required/);
  refuses(file({ name: undefined }), /damaged.*name/);
  refuses(file({ steps: [] }), /no steps/);
  refuses("x".repeat(MAX_WORKFLOW_FILE_BYTES + 1), /too large/);
  assert.equal(
    readWorkflowFile(`\uFEFF${JSON.stringify(file())}`).name,
    "Orders",
  );
});

test("unknown and mixed up steps are refused", () => {
  refuses(withStep({ type: "SHELL" }), /doesn't have: "SHELL"/);
  refuses(withStep({ type: "INITIAL" }), /doesn't have/);
  for (const type of ["__proto__", "constructor", "toString"]) {
    refuses(withStep({ type }), /doesn't have/);
  }
  refuses(withStep({ type: "SLACK", position: { x: "1", y: 0 } }), /damaged/);
  refuses(withStep({ type: "SLACK", position: { x: 1e12, y: 0 } }), /damaged/);
  refuses(
    withStep({ type: "SLACK", data: { variableName: "note", content: {} } }),
    /Slack step "note" has a setting that can't be read: content/,
  );
  refuses(
    withStep({ type: "CONDITION", data: { rules: [null] } }),
    /can't be read: rules/,
  );
  refuses(
    withStep({ type: "HTTP_REQUEST", data: { headers: "x" } }),
    /can't be read: headers/,
  );
  const [step] = file().steps;
  refuses(file({ steps: [step, step], connections: [] }), /Two steps/);
  refuses(
    file({ steps: Array.from({ length: 501 }, () => step) }),
    /up to 500 steps/,
  );
});

test("connections that make no sense are refused", () => {
  const connect = (...connections: unknown[]) => file({ connections });
  refuses(connect({ from: "start", to: "gone" }), /"gone".*isn't in the file/);
  refuses(connect({ from: "note", to: "start" }), /lead into a trigger/);
  refuses(connect({ from: "check", to: "note" }), /yes or no/);
  refuses(
    connect({ from: "start", to: "check", branch: "yes" }),
    /isn't a condition/,
  );
  refuses(connect({ from: "note", to: "note" }), /loop/);
  refuses(
    connect(
      { from: "note", to: "check" },
      { from: "check", to: "note", branch: "no" },
    ),
    /loop/,
  );
});

test("hostile files fail fast and leave no trace", () => {
  const deep = `${"[".repeat(100_000)}${"]".repeat(100_000)}`;
  refuses(
    JSON.stringify(withStep({ type: "SLACK", data: { content: "@" } })).replace(
      '"@"',
      deep,
    ),
    /damaged/,
  );

  const polluted = JSON.stringify(
    withStep({ type: "SLACK", data: { content: "Hi", extra: "@" } }),
  )
    .replace('"@"', '{"__proto__":{"isAdmin":true}}')
    .replace('"format"', '"__proto__":{"isAdmin":true},"format"');
  readWorkflowFile(polluted);
  assert.equal(({} as Record<string, unknown>).isAdmin, undefined);
});

test("file names are safe on every system", () => {
  assert.equal(getWorkflowFileName("AI council"), "ai-council.m9m.json");
  assert.equal(
    getWorkflowFileName("../../etc/passwd\0"),
    "etc-passwd.m9m.json",
  );
  assert.equal(getWorkflowFileName("दैनिक रिपोर्ट"), "दैनिक-रिपोर्ट.m9m.json");
  assert.equal(getWorkflowFileName("🎉"), "workflow.m9m.json");
  assert.ok(getWorkflowFileName("x".repeat(100)).length < 80);
  assert.equal(getFileSizeProblem(10), null);
});
