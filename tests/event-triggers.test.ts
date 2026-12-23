import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { getCanvasFingerprint } from "../src/features/editor/lib/canvas-snapshot";
import { getRunBlocker } from "../src/features/editor/lib/graph";
import {
  getLiveState,
  getNodeSummary,
} from "../src/features/editor/lib/node-catalog";
import { getTriggerSetup } from "../src/features/editor/lib/setup-guide";
import { getTemplateProblem } from "../src/features/editor/lib/template-checks";
import { getUpstreamVariables } from "../src/features/editor/lib/variables";
import { redactSecretsInText } from "../src/features/executions/lib/redact-execution-output";
import { resolveTemplate } from "../src/features/executions/lib/template";
import {
  isChosenGithubEvent,
  isNewGithubActivity,
} from "../src/features/triggers/components/github-trigger/events";
import {
  buildGithubData,
  getGithubEventId,
  parseGithubBody,
  verifyGithubSignature,
} from "../src/features/triggers/components/github-trigger/utils";
import {
  getQuery,
  getSafeHeaders,
  getWebhookEventId,
  parseWebhookBody,
} from "../src/features/triggers/components/webhook-trigger/request";
import { createRateLimiter } from "../src/features/triggers/lib/rate-limit";
import {
  buildSample,
  getSampleFields,
} from "../src/features/triggers/lib/sample";
import { parseTriggerEvent } from "../src/features/triggers/lib/trigger-event";
import { mergeStoredNodeData } from "../src/features/workflows/server/graph";

const bytes = (text: string) => new TextEncoder().encode(text);

test("reads every body type a sender may use", async () => {
  const read = (text: string, type: string | null) =>
    parseWebhookBody(bytes(text), type);

  assert.deepEqual(await read('{"a":1}', "application/json"), { a: 1 });
  assert.deepEqual(
    await read('{"a":1}', "application/ld+json; charset=utf-8"),
    {
      a: 1,
    },
  );
  assert.deepEqual(
    await read("a=1&b=2&b=3", "application/x-www-form-urlencoded"),
    { a: "1", b: ["2", "3"] },
  );
  assert.deepEqual(
    await read('{"a":"x=y"}', "application/x-www-form-urlencoded"),
    { a: "x=y" },
  );
  assert.equal(await read("hello", "text/plain"), "hello");
  assert.deepEqual(await read('{"a":1}', null), { a: 1 });
  assert.equal(await read("{oops", null), "{oops");
  assert.equal(await read("", "application/json"), "");
  await assert.rejects(read("{oops", "application/json"), /valid JSON/);
  await assert.rejects(
    read(`${"[".repeat(5_000)}${"]".repeat(5_000)}`, "application/json"),
    /nested too deeply/,
  );

  const form = new FormData();
  form.append("name", "Ada");
  form.append("file", new File(["abc"], "cv.txt", { type: "text/plain" }));
  const request = new Request("http://x.test", { method: "POST", body: form });
  assert.deepEqual(
    await parseWebhookBody(
      new Uint8Array(await request.arrayBuffer()),
      request.headers.get("content-type"),
    ),
    { name: "Ada", file: { fileName: "cv.txt", type: "text/plain", size: 3 } },
  );
  await assert.rejects(
    read("broken", "multipart/form-data; boundary=x"),
    /form data/,
  );
});

test("never passes on private headers or the link's key", () => {
  assert.deepEqual(
    getSafeHeaders(
      new Headers({
        authorization: "Bearer x",
        cookie: "a=b",
        "x-api-key": "k",
        "x-hub-signature-256": "s",
        "x-forwarded-for": "1.1.1.1",
        "x-shopify-topic": "orders/create",
        "content-type": "application/json",
        "stripe-signature": "s",
        referer: "http://x.test",
      }),
    ),
    { "content-type": "application/json", "x-shopify-topic": "orders/create" },
  );
  assert.deepEqual(
    getQuery(new URLSearchParams("m9m_key=secret&m9m_test=1&a=1&a=2")),
    { a: ["1", "2"] },
  );
  assert.equal(
    redactSecretsInText(
      "https://m9m.test/api/webhooks/in/a?m9m_key=abcdefghij",
    ),
    "https://m9m.test/api/webhooks/in/a?[redacted]",
  );
});

test("an idempotency key gives a stable run id, otherwise each is new", () => {
  const id = getWebhookEventId("w", "n", "key");
  assert.equal(getWebhookEventId("w", "n", "key"), id);
  assert.notEqual(getWebhookEventId("w", "n2", "key"), id);
  assert.notEqual(
    getWebhookEventId("w", "n", null),
    getWebhookEventId("w", "n", null),
  );
});

test("limits requests per trigger and recovers", () => {
  let now = 0;
  const allow = createRateLimiter(60, () => now);
  for (let index = 0; index < 60; index++) assert.ok(allow("a").allowed);
  assert.deepEqual(allow("a"), { allowed: false, retryAfterSeconds: 1 });
  assert.ok(allow("b").allowed);
  now = 1_000;
  assert.ok(allow("a").allowed);
  assert.equal(allow("a").allowed, false);
});

test("samples are small, redacted and offered as working variables", () => {
  const body = {
    name: "Ada",
    "Full name": "Ada Lovelace",
    password: "hunter2",
    items: Array.from({ length: 50 }, (_, id) => ({ id })),
    long: "x".repeat(10_000),
    nested: { a: { b: [1, 2] } },
    'odd"key': "skipped",
    nul: "a\u0000b",
  };
  const sample = buildSample({ webhook: { body } }, new Date(0));
  const json = JSON.stringify(sample);
  assert.ok(json.length < 9_000);
  assert.ok(!json.includes("hunter2"));
  assert.ok(!json.includes("\\u0000"));

  const fields = getSampleFields(
    "webhook.body",
    (sample.data.webhook as { body: unknown }).body,
  );
  const tokens = fields.map((field) => field.token);
  assert.ok(tokens.includes("{{webhook.body.name}}"));
  assert.ok(tokens.includes('{{lookup webhook.body "Full name"}}'));
  assert.ok(tokens.includes("{{webhook.body.items.[0].id}}"));
  assert.ok(!tokens.some((token) => token.includes("odd")));
  for (const { token, example } of fields) {
    assert.equal(getTemplateProblem(token), null, token);
    assert.equal(resolveTemplate(token, sample.data), example, token);
  }

  const huge = Object.fromEntries(
    Array.from({ length: 5_000 }, (_, index) => [
      `key${index}`,
      { deep: { deeper: "y".repeat(500) } },
    ]),
  );
  assert.ok(
    JSON.stringify(buildSample({ webhook: { body: huge } }, new Date()))
      .length < 9_000,
  );
});

test("received fields appear in the variable picker", () => {
  const trigger = {
    id: "t",
    type: "WEBHOOK_TRIGGER",
    position: { x: 0, y: 0 },
    data: {
      sample: buildSample(
        { webhook: { body: { email: "a@test.dev" }, query: { ref: "x" } } },
        new Date(),
      ),
    },
  };
  const edges = [{ source: "t", target: "a" }];
  const tokens = (node: typeof trigger | { data: object }) =>
    getUpstreamVariables(
      "a",
      [{ ...trigger, ...node }],
      edges,
    )[0].variables.map((variable) => variable.token);
  assert.deepEqual(tokens(trigger).slice(0, 2), [
    "{{webhook.body.email}}",
    "{{webhook.query.ref}}",
  ]);
  assert.equal(tokens({ data: {} })[0], '{{lookup webhook.body "name"}}');
});

test("checks GitHub signatures on the raw body", () => {
  const body = bytes('{"zen":"Hi"}');
  const sign = (secret: string) =>
    `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  assert.equal(verifyGithubSignature(body, sign("s"), "s"), true);
  assert.equal(verifyGithubSignature(body, sign("other"), "s"), false);
  assert.equal(verifyGithubSignature(bytes("{}"), sign("s"), "s"), false);
  assert.equal(verifyGithubSignature(body, null, "s"), false);
  assert.equal(verifyGithubSignature(body, "sha256=abc", "s"), false);
  assert.equal(verifyGithubSignature(body, sign(""), ""), false);
  assert.equal(verifyGithubSignature(body, sign("unset"), ""), false);
});

test("reads GitHub payloads sent as JSON or as a form", () => {
  const form = new URLSearchParams({ payload: '{"a":"x&y"}' }).toString();
  assert.deepEqual(
    parseGithubBody(bytes(form), "application/x-www-form-urlencoded"),
    { a: "x&y" },
  );
  assert.deepEqual(parseGithubBody(bytes('{"a":1}'), "application/json"), {
    a: 1,
  });
  assert.equal(parseGithubBody(bytes("[]"), "application/json"), null);
  assert.equal(parseGithubBody(bytes("nope"), null), null);
  assert.equal(
    getGithubEventId("w", "n", "d", body1),
    getGithubEventId("w", "n", "d", body2),
  );
  assert.notEqual(
    getGithubEventId("w", "n", null, body1),
    getGithubEventId("w", "n", null, body2),
  );
});
const body1 = bytes("1");
const body2 = bytes("2");

test("gives each GitHub event friendly fields", () => {
  const base = {
    repository: { full_name: "o/r", html_url: "https://github.com/o/r" },
    sender: { login: "ada" },
  };
  const read = (event: string, payload: object) =>
    buildGithubData(event, { ...base, ...payload }).github;

  const push = read("push", {
    ref: "refs/heads/feat/x",
    compare: "https://c",
    head_commit: { message: "Fix it\n\nDetails" },
  });
  assert.deepEqual(
    [push.title, push.message, push.branch, push.url, push.sender, push.repo],
    ["Fix it", "Fix it\n\nDetails", "feat/x", "https://c", "ada", "o/r"],
  );
  assert.equal(
    read("push", { ref: "refs/heads/x", deleted: true, head_commit: null })
      .title,
    "Deleted x",
  );
  const pull = read("pull_request", {
    action: "opened",
    pull_request: {
      title: "Add",
      body: null,
      html_url: "https://p",
      number: 7,
      head: { ref: "b" },
    },
  });
  assert.deepEqual(
    [pull.action, pull.title, pull.message, pull.branch, pull.number],
    ["opened", "Add", "", "b", "7"],
  );
  assert.equal(read("star", { action: "created" }).title, "ada starred o/r");
  const comment = read("issue_comment", {
    action: "created",
    issue: { title: "Bug", number: 3 },
    comment: { body: "Same", html_url: "https://c" },
  });
  assert.deepEqual(
    [comment.title, comment.message, comment.url],
    ["Bug", "Same", "https://c"],
  );
  assert.equal(
    read("commit_comment", { comment: { body: "x", commit_id: "abcdef123" } })
      .title,
    "Comment on abcdef1",
  );
  assert.equal(
    read("release", { release: { name: null, tag_name: "v1" } }).title,
    "v1",
  );

  assert.equal(isChosenGithubEvent("issue_comment", ["comments"]), true);
  assert.deepEqual(
    [undefined, "opened", "published", "labeled", "closed"].map(
      isNewGithubActivity,
    ),
    [true, true, true, false, false],
  );
  assert.equal(isChosenGithubEvent("fork", ["push", "comments"]), false);
});

test("the canvas can't set what the server owns", () => {
  const protect = (secret: string) => `enc(${secret})`;
  const stored = {
    type: "WEBHOOK_TRIGGER",
    data: {
      secret: "s",
      sample: { receivedAt: "a", data: {} },
    },
  };
  assert.deepEqual(
    mergeStoredNodeData(
      { type: "WEBHOOK_TRIGGER", data: { secret: "evil", sample: "evil" } },
      stored,
      protect,
    ),
    { ...stored.data, secret: "enc(s)" },
  );
  assert.deepEqual(
    mergeStoredNodeData(
      {
        type: "GITHUB_TRIGGER",
        data: { hasStoredSecret: true, events: ["star", "x"] },
      },
      undefined,
      protect,
    ),
    { events: ["star"] },
  );

  const schedule = {
    rule: { mode: "daily", time: "09:00" },
    timezone: "UTC",
    active: true,
    activatedAt: "2020-01-01T00:00:00.000Z",
  };
  const merge = (data: Record<string, unknown>, previous?: object) =>
    mergeStoredNodeData(
      { type: "SCHEDULE_TRIGGER", data },
      previous && { type: "SCHEDULE_TRIGGER", data: previous },
      protect,
    ).schedule as typeof schedule | undefined;
  assert.deepEqual(
    merge({ schedule: { ...schedule, active: false } }, { schedule }),
    schedule,
  );
  const restored = merge({ schedule });
  assert.equal(restored?.active, true);
  assert.notEqual(restored?.activatedAt, schedule.activatedAt);
  assert.equal(merge({ schedule: { rule: "x" } }), undefined);
});

test("triggers say what they need and whether they are live", () => {
  assert.equal(getTriggerSetup("SCHEDULE_TRIGGER", {}), "Choose when it runs");
  assert.equal(getTriggerSetup("WEBHOOK_TRIGGER", {}), "Get your link");
  assert.equal(
    getTriggerSetup("WEBHOOK_TRIGGER", { hasStoredSecret: true }),
    null,
  );
  assert.match(
    getTriggerSetup("GITHUB_TRIGGER", { hasStoredSecret: true }) ?? "",
    /Connect/,
  );

  const schedule = {
    rule: { mode: "daily", time: "09:00" },
    timezone: "UTC",
    active: true,
    activatedAt: "2020-01-01T00:00:00.000Z",
  };
  assert.deepEqual(getLiveState("SCHEDULE_TRIGGER", { schedule }), {
    isOn: true,
    label: "On",
  });
  assert.equal(
    getLiveState("SCHEDULE_TRIGGER", {
      schedule: { ...schedule, active: false },
    })?.label,
    "Off",
  );
  assert.equal(
    getNodeSummary("GITHUB_TRIGGER", { hasStoredSecret: true }),
    "Waiting for GitHub",
  );
  assert.equal(
    getNodeSummary("GITHUB_TRIGGER", {
      connectedAt: "x",
      events: ["push", "star"],
    }),
    "On push, star",
  );
});

test("received events don't count as unsaved changes", () => {
  const node = (data: Record<string, unknown>) => ({
    nodes: [
      { id: "a", type: "WEBHOOK_TRIGGER", position: { x: 0, y: 0 }, data },
    ],
    edges: [],
  });
  assert.equal(
    getCanvasFingerprint(node({ hasStoredSecret: true, sample: 1 })),
    getCanvasFingerprint(node({})),
  );
  assert.notEqual(
    getCanvasFingerprint(node({ schedule: 1 })),
    getCanvasFingerprint(node({})),
  );
});

test("an event workflow can be tried without a manual trigger", () => {
  const nodes = [
    { id: "t", type: "WEBHOOK_TRIGGER", data: {} },
    { id: "a", type: "HTTP_REQUEST", data: {} },
  ];
  assert.match(getRunBlocker(nodes, [], "t")?.message ?? "", /after Webhook/);
  assert.match(
    getRunBlocker(nodes, [{ source: "t", target: "a" }], "t")?.message ?? "",
    /add a URL/,
  );
});

test("reads live trigger events and ignores anything else", () => {
  const event = {
    type: "trigger",
    nodeId: "n",
    receivedAt: "2026-01-01",
    isTest: true,
    isConnectionCheck: false,
  };
  assert.deepEqual(parseTriggerEvent(JSON.stringify(event)), {
    ...event,
    sample: undefined,
  });
  for (const raw of ["", "null", "{}", '{"type":"node","nodeId":"n"}']) {
    assert.equal(parseTriggerEvent(raw), null);
  }
});
