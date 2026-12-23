import assert from "node:assert/strict";
import test from "node:test";
import { getCanvasFingerprint } from "../src/features/editor/lib/canvas-snapshot";
import {
  getCopyName,
  getFreeName,
} from "../src/features/workflows/lib/workflow-name";
import {
  copyNodeData,
  mergeStoredNodeData,
  toClientNodeData,
  workflowNameSchema,
} from "../src/features/workflows/server/graph";
import { NodeType } from "../src/generated/prisma/enums";

const SECRETS: Array<[string, string]> = [
  [NodeType.GOOGLE_FORM_TRIGGER, "secret"],
  [NodeType.STRIPE_TRIGGER, "webhookSecret"],
  [NodeType.WEBHOOK_TRIGGER, "secret"],
  [NodeType.GITHUB_TRIGGER, "secret"],
  [NodeType.GITLAB_TRIGGER, "secret"],
  [NodeType.SHOPIFY_TRIGGER, "secret"],
  [NodeType.TYPEFORM_TRIGGER, "secret"],
  [NodeType.TELEGRAM_TRIGGER, "secret"],
  [NodeType.GEMINI, "apiKey"],
  [NodeType.OPENAI, "apiKey"],
  [NodeType.ANTHROPIC, "apiKey"],
  [NodeType.SLACK, "webhookUrl"],
  [NodeType.DISCORD, "webhookUrl"],
  [NodeType.TELEGRAM, "botToken"],
  [NodeType.EMAIL, "apiKey"],
  [NodeType.HTTP_REQUEST, "savedHeaderValue"],
];

test("stored secrets reach neither the browser nor a copy", () => {
  for (const [type, field] of SECRETS) {
    const stored = { type, data: { [field]: "hidden", keep: 1 } };
    assert.deepEqual(toClientNodeData(stored), {
      keep: 1,
      hasStoredSecret: true,
    });
    assert.deepEqual(copyNodeData(stored), { keep: 1 });
  }
  assert.deepEqual(toClientNodeData({ type: NodeType.SLACK, data: null }), {});
});

test("copied triggers start disconnected and switched off", () => {
  const schedule = {
    rule: { mode: "daily", time: "09:00" },
    timezone: "UTC",
    active: true,
    activatedAt: "2026-01-01T00:00:00.000Z",
  };
  assert.deepEqual(
    copyNodeData({ type: NodeType.SCHEDULE_TRIGGER, data: { schedule } }),
    { schedule: { ...schedule, active: false } },
  );
  assert.deepEqual(
    copyNodeData({
      type: NodeType.GITHUB_TRIGGER,
      data: {
        secret: "s",
        connectedAt: "x",
        sample: { receivedAt: "x", data: {} },
        events: ["star"],
      },
    }),
    { events: ["star"] },
  );
});

test("the stored secret flag is only ever set by the server", () => {
  const data = { hasStoredSecret: true, keep: 1 };
  for (const type of [NodeType.SLACK, NodeType.HTTP_REQUEST]) {
    assert.deepEqual(
      mergeStoredNodeData({ type, data }, undefined, (secret) => secret),
      { keep: 1 },
    );
    assert.deepEqual(toClientNodeData({ type, data }), { keep: 1 });
  }
  const canvas = (value: Record<string, unknown>) =>
    getCanvasFingerprint({
      nodes: [
        {
          id: "a",
          type: NodeType.SLACK,
          position: { x: 0, y: 0 },
          data: value,
        },
      ],
      edges: [],
    });
  assert.equal(canvas(data), canvas({ keep: 1 }));
});

test("a copied request leaves typed-in keys behind", () => {
  const copy = (data: Record<string, unknown>) =>
    copyNodeData({ type: NodeType.HTTP_REQUEST, data });

  assert.deepEqual(
    copy({
      endpoint: "https://a.dev/x?page=2&api_key=abc&token={{a.b}}",
      headers: [
        { key: "Authorization", value: "Bearer abc" },
        { key: "X-Api-Key", value: "{{login.key}}" },
        { key: "X-Custom", value: "sk-abcdefghijkl" },
        { key: "Accept", value: "application/json" },
      ],
      body: '{"key":"sk-abcdefghijkl","name":"Ann"}',
    }),
    {
      endpoint: "https://a.dev/x?page=2&api_key=&token={{a.b}}",
      headers: [
        { key: "Authorization", value: "" },
        { key: "X-Api-Key", value: "{{login.key}}" },
        { key: "X-Custom", value: "" },
        { key: "Accept", value: "application/json" },
      ],
      body: '{"key":"[redacted]","name":"Ann"}',
    },
  );
  assert.deepEqual(
    copy({
      endpoint: "https://ann:pa55word@a.dev/run?design=2&sig=abc",
      body: '{"password": "hunter2","api_key":"{{a.key}}","page":"2","max_tokens":5}',
    }),
    {
      endpoint: "https://a.dev/run?design=2&sig=",
      body: '{"password": "","api_key":"{{a.key}}","page":"2","max_tokens":5}',
    },
  );
  assert.equal(
    copy({ endpoint: "https://hooks.slack.com/services/T0/B0/xyz" }).endpoint,
    "",
  );
});

test("new names stay free, short and readable", () => {
  assert.equal(getFreeName("My workflow", []), "My workflow");
  assert.equal(getFreeName("A", ["A", "A 2"]), "A 3");
  assert.equal(getCopyName("Orders"), "Orders copy");
  assert.equal(getCopyName("Orders copy 2"), "Orders copy");
  assert.equal(getFreeName(getCopyName("O copy"), ["O copy"]), "O copy 2");

  const long = "x".repeat(100);
  const name = getFreeName(getCopyName(long), [getCopyName(long)]);
  assert.ok(workflowNameSchema.safeParse(name).success);
  assert.notEqual(name, getCopyName(long));
});
