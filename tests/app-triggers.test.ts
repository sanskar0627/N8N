import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { nodeDefinitions } from "../src/features/editor/lib/node-definitions";
import { scoreStep } from "../src/features/editor/lib/step-search";
import { getChatIdProblem } from "../src/features/executions/components/telegram/config";
import { redactExecutionOutput } from "../src/features/executions/lib/redact-execution-output";
import {
  isWantedGitlabEvent,
  readGitlabEvents,
} from "../src/features/triggers/components/gitlab-trigger/events";
import {
  buildGitlabData,
  getGitlabDelivery,
} from "../src/features/triggers/components/gitlab-trigger/utils";
import { getShopifySecretProblem } from "../src/features/triggers/components/shopify-trigger/topics";
import { buildShopifyData } from "../src/features/triggers/components/shopify-trigger/utils";
import { buildTelegramData } from "../src/features/triggers/components/telegram-trigger/message";
import { buildTypeformData } from "../src/features/triggers/components/typeform-trigger/utils";
import { isWatching } from "../src/features/triggers/components/workflow-failed-trigger/config";
import { isPublicAddress } from "../src/features/triggers/lib/public-address";
import {
  isBase64Signature,
  isSameSecret,
} from "../src/features/triggers/lib/verify-signature";
import {
  copyNodeData,
  mergeStoredNodeData,
  toClientNodeData,
} from "../src/features/workflows/server/graph";
import {
  buildWorkflowFile,
  readWorkflowFile,
} from "../src/features/workflows/server/workflow-file";

const bytes = (text: string) => new TextEncoder().encode(text);

const findSteps = (search: string) =>
  nodeDefinitions
    .map(({ label, keywords }) => ({
      label,
      score: scoreStep(label, search, keywords),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ label }) => label);

test("searching the steps finds what people mean", () => {
  assert.deepEqual(findSteps("telegram").sort(), [
    "Telegram",
    "Telegram message",
  ]);
  assert.deepEqual(findSteps("merge request"), ["GitLab"]);
  for (const [search, label] of [
    ["chatbot", "Telegram message"],
    ["Order", "Shopify"],
    ["blog", "RSS feed"],
    ["survey", "Typeform"],
    ["error", "Workflow failed"],
    ["cron", "Schedule"],
  ]) {
    assert.ok(findSteps(search).includes(label), search);
  }
  assert.deepEqual(findSteps("zzz"), []);
});

test("signatures and tokens only match exactly", () => {
  const sign = (body: string, secret: string) =>
    createHmac("sha256", secret).update(body).digest("base64");
  assert.ok(isBase64Signature(bytes("{}"), sign("{}", "s"), "s"));
  assert.ok(!isBase64Signature(bytes("{ }"), sign("{}", "s"), "s"));
  assert.ok(!isBase64Signature(bytes("{}"), sign("{}", "x"), "s"));
  assert.ok(!isBase64Signature(bytes("{}"), null, "s"));
  assert.ok(!isBase64Signature(bytes("{}"), sign("{}", "unset"), ""));
  assert.ok(isSameSecret("abc", "abc"));
  for (const [provided, expected] of [
    ["abd", "abc"],
    ["", ""],
    [null, "abc"],
    ["abc", ""],
  ] as const) {
    assert.ok(!isSameSecret(provided, expected));
  }
});

test("Telegram messages become text, chat and command", () => {
  const read = (message: object) =>
    buildTelegramData({
      update_id: 5,
      message: {
        chat: { id: -100123, type: "group", title: "Team" },
        from: { id: 1, is_bot: false, first_name: "Ada", last_name: "L" },
        ...message,
      },
    })?.telegram;

  const plain = read({ text: "Hi there" });
  assert.deepEqual(
    [plain?.text, plain?.chatId, plain?.from, plain?.command, plain?.kind],
    ["Hi there", "-100123", "Ada L", "", "text"],
  );
  assert.equal(getChatIdProblem(plain?.chatId ?? ""), null);
  const command = read({ text: "/Ask@my_bot  why is it\nlate" });
  assert.deepEqual(
    [command?.command, command?.commandText],
    ["ask", "why is it\nlate"],
  );
  assert.equal(read({ text: "/start" })?.command, "start");
  assert.equal(read({ text: "a /start" })?.command, "");
  assert.deepEqual(
    [read({ photo: [], caption: "Look" })?.kind, read({ voice: {} })?.text],
    ["photo", ""],
  );
  assert.equal(read({ new_chat_members: [] }), undefined);
  assert.equal(
    read({ text: "x", from: { is_bot: true, first_name: "Bot" } }),
    undefined,
  );
  assert.equal(buildTelegramData({ update_id: 1 }), null);
  assert.equal(buildTelegramData({ message: null }), null);
});

test("GitLab events are filtered and described", () => {
  const project = {
    path_with_namespace: "g/p",
    web_url: "https://gl.test/g/p",
  };
  const read = (payload: object) =>
    buildGitlabData({ project, user: { username: "ada" }, ...payload }).gitlab;
  const push = read({
    object_kind: "push",
    user: undefined,
    user_username: "lin",
    ref: "refs/heads/feat/x",
    checkout_sha: "2",
    commits: [
      { id: "1", message: "First", url: "u1" },
      { id: "2", message: "Second\n\nMore", url: "u2" },
    ],
  });
  assert.deepEqual(
    [push.title, push.url, push.branch, push.sender, push.project, push.event],
    ["Second", "u2", "feat/x", "lin", "g/p", "push"],
  );
  const pipeline = read({
    object_kind: "pipeline",
    object_attributes: { id: 9, ref: "main", status: "failed" },
  });
  assert.deepEqual(
    [pipeline.title, pipeline.status, pipeline.url],
    ["Pipeline failed on main", "failed", "https://gl.test/g/p/-/pipelines/9"],
  );
  const note = read({
    object_kind: "note",
    object_attributes: { note: "Same", url: "u", action: "create" },
    merge_request: { title: "Add", iid: 3, source_branch: "b" },
  });
  assert.deepEqual(
    [note.title, note.message, note.number, note.branch],
    ["Add", "Same", "3", "b"],
  );
  assert.equal(
    read({ object_kind: "tag_push", ref: "refs/tags/v1", after: "a" }).url,
    "https://gl.test/g/p/-/tags/v1",
  );

  const wants = (
    kind: string,
    object_attributes: object,
    onlyNew = true,
    chosen: Parameters<typeof isWantedGitlabEvent>[1] = [
      "issue",
      "pipeline",
      "comment",
      "tag",
    ],
  ) =>
    isWantedGitlabEvent(
      { object_kind: kind, object_attributes },
      chosen,
      onlyNew,
    );
  assert.ok(wants("issue", { action: "open" }));
  assert.ok(wants("work_item", { action: "open" }));
  assert.ok(!wants("issue", { action: "update" }));
  assert.ok(wants("issue", { action: "update" }, false));
  assert.ok(!wants("push", {}));
  assert.ok(!wants("pipeline", { status: "running" }, false));
  assert.ok(wants("pipeline", { status: "success" }));
  assert.ok(wants("note", { action: "create" }));
  assert.deepEqual(readGitlabEvents(["x"]), ["push"]);
  assert.equal(
    getGitlabDelivery(
      new Headers({ "idempotency-key": "a", "x-gitlab-event-uuid": "b" }),
    ),
    "a",
  );
  assert.equal(
    getGitlabDelivery(new Headers({ "x-gitlab-event-uuid": "b" })),
    "b",
  );
});

test("Shopify orders get a price, customer and list of items", () => {
  const order = {
    id: 9,
    name: "#1001",
    total_price: "1049.90",
    currency: "EUR",
    email: "a@test.dev",
    customer: { first_name: "Ada", last_name: "L" },
    line_items: [
      { title: "Shirt", variant_title: "Blue", quantity: 2 },
      { title: "Mug", quantity: 1 },
    ],
  };
  const { shopify } = buildShopifyData(
    "orders/create",
    "shop.myshopify.com",
    order,
  );
  assert.deepEqual(
    [shopify.title, shopify.price, shopify.total, shopify.customerName],
    ["Order #1001", "1049.90 EUR", 1049.9, "Ada L"],
  );
  assert.equal(shopify.items, "2 x Shirt (Blue), 1 x Mug");
  assert.equal(shopify.url, "https://shop.myshopify.com/admin/orders/9");
  assert.equal(
    buildShopifyData("orders/create", "evil.test/x", order).shopify.url,
    "",
  );
  const refund = buildShopifyData("refunds/create", null, {
    order_id: 9,
    transactions: [
      { kind: "refund", amount: "10.10", currency: "EUR" },
      { kind: "refund", amount: "0.20", currency: "EUR" },
    ],
  }).shopify;
  assert.equal(refund.price, "10.30 EUR");
  const product = buildShopifyData("products/update", null, {
    title: "Mug",
    variants: [{ price: "5.00" }],
  }).shopify;
  assert.deepEqual([product.title, product.price], ["Mug", "5.00"]);
  assert.equal(
    buildShopifyData("customers/create", null, { email: "a@b.test" }).shopify
      .title,
    "a@b.test",
  );
  assert.match(getShopifySecretProblem("shpat_123456789012345") ?? "", /token/);
  assert.equal(getShopifySecretProblem("a1".repeat(32)), null);
});

test("Typeform answers are listed by question", () => {
  const answer = (id: string, type: string, value: unknown) => ({
    type,
    [type]: value,
    field: { id, ref: `ref-${id}` },
  });
  const { typeform } = buildTypeformData({
    event_type: "form_response",
    form_response: {
      submitted_at: "2026-01-01T00:00:00Z",
      calculated: { score: 3 },
      hidden: { source: "ad" },
      definition: {
        title: "Quiz",
        fields: [
          { id: "1", title: "Name" },
          { id: "2", title: "Hi {{field:1}}, pick" },
          { id: "3", title: "Name" },
          {
            id: "g",
            title: "Group",
            properties: { fields: [{ id: "4", title: "Inside" }] },
          },
          { id: "5", title: "Agree" },
          { id: "6", title: "__proto__" },
        ],
      },
      answers: [
        answer("1", "text", "Ada"),
        answer("2", "choices", { labels: ["A", "B"], other: "C" }),
        answer("3", "email", "a@test.dev"),
        answer("4", "choice", { label: "Yes please" }),
        answer("5", "boolean", false),
        answer("6", "number", 0),
        answer("9", "file_url", "https://f.test/x"),
      ],
    },
  });
  assert.deepEqual(typeform.answers, {
    Name: "Ada",
    "Hi ..., pick": "A, B, C",
    "Name (2)": "a@test.dev",
    Inside: "Yes please",
    Agree: "No",
    "Question 6": 0,
    "ref-9": "https://f.test/x",
  });
  assert.deepEqual(
    [typeform.formTitle, typeform.email, typeform.score, typeform.hidden],
    ["Quiz", "a@test.dev", 3, { source: "ad" }],
  );
  assert.deepEqual(buildTypeformData({}).typeform.answers, {});
});

test("watches all workflows unless some are chosen", () => {
  assert.ok(isWatching(undefined, "a"));
  assert.ok(isWatching([], "a"));
  assert.ok(isWatching(["a"], "a"));
  assert.ok(!isWatching(["b"], "a"));
});

test("only public https addresses can receive messages", () => {
  assert.ok(isPublicAddress("https://m9m.example.com"));
  for (const address of [
    "http://m9m.example.com",
    "https://localhost:3000",
    "https://192.168.1.4",
    "https://[::1]",
    "https://box.local",
  ]) {
    assert.ok(!isPublicAddress(address), address);
  }
});

const activeSchedule = {
  rule: { mode: "minutes", every: 15 },
  timezone: "UTC",
  active: true,
  activatedAt: "2026-01-01T00:00:00.000Z",
  activeSince: "2026-01-01T00:00:00.000Z",
};
const rssNode = {
  type: "RSS_TRIGGER",
  data: {
    feedUrl: "https://a.test/feed?format=rss&token=abc",
    schedule: activeSchedule,
    feedState: { seen: ["a"], etag: "e" },
    feedSlot: 5,
    feedCheck: { checkedAt: "x" },
    feedTitle: "A",
    sample: { receivedAt: "x", data: {} },
  },
};
const telegramNode = {
  type: "TELEGRAM_TRIGGER",
  data: {
    credentialId: "c",
    secret: "s",
    botId: "1",
    botUsername: "b",
    connectedAt: "x",
  },
};

test("what a feed remembers stays on the server", () => {
  const visible = toClientNodeData(rssNode);
  assert.equal(visible.feedState, undefined);
  assert.equal(visible.feedSlot, undefined);
  assert.equal(visible.feedTitle, "A");
  const merged = mergeStoredNodeData(
    {
      type: "RSS_TRIGGER",
      data: { feedUrl: "http://evil.test", feedState: 1 },
    },
    rssNode,
    (secret) => secret,
  );
  assert.deepEqual(merged, rssNode.data);
});

test("copied, exported and imported triggers arrive switched off", () => {
  const { schedule, ...copy } = copyNodeData(rssNode);
  assert.deepEqual(copy, { feedUrl: "https://a.test/feed?format=rss&token=" });
  assert.equal((schedule as typeof activeSchedule).active, false);
  assert.deepEqual(copyNodeData(telegramNode), { credentialId: "c" });
  assert.deepEqual(
    copyNodeData({
      type: "WORKFLOW_FAILED_TRIGGER",
      data: { workflowIds: ["private-id"] },
    }),
    {},
  );

  const nodes = [rssNode, telegramNode].map((node, index) => ({
    ...node,
    id: `n${index}`,
    position: { x: index, y: 0 },
  }));
  const file = buildWorkflowFile({ name: "A", nodes, connection: [] });
  const text = JSON.stringify(file);
  for (const hidden of ["seen", "etag", "abc", '"s"', "botId", "activatedAt"]) {
    assert.ok(!text.includes(hidden), hidden);
  }
  const forged = structuredClone(file);
  forged.steps[0].data.schedule = activeSchedule;
  forged.steps[0].data.feedState = { seen: [] };
  const [rss] = readWorkflowFile(JSON.stringify(forged)).nodes;
  assert.equal((rss.data?.schedule as typeof activeSchedule).active, false);
  assert.equal(rss.data?.feedState, undefined);
});

test("a feed can't be made to run too often through the canvas", () => {
  const merge = (every: number) =>
    mergeStoredNodeData(
      {
        type: "RSS_TRIGGER",
        data: {
          feedUrl: "javascript:x",
          schedule: { ...activeSchedule, rule: { mode: "minutes", every } },
        },
      },
      undefined,
      (secret) => secret,
    );
  assert.equal(merge(5).schedule, undefined);
  assert.equal(merge(5).feedUrl, undefined);
  assert.ok(merge(30).schedule);
});

test("redaction leaves the fields of these triggers readable", () => {
  const data = buildTelegramData({
    message: { chat: { id: 1 }, from: { first_name: "A" }, text: "Hi" },
  });
  assert.deepEqual(redactExecutionOutput(data), data);
});
