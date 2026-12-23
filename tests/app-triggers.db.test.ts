import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import test, { after, before } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) process.env.DATABASE_URL = url;
process.env.ENCRYPTION_KEY ??= "a-test-encryption-key";
process.env.BETTER_AUTH_URL = "https://m9m.example.com";
delete process.env.INNGEST_DEV;
delete process.env.POLAR_ACCESS_TOKEN;

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/features/triggers/server/feed-check")),
  ...(await import("../src/features/triggers/server/failure-alerts")),
  ...(await import("../src/features/triggers/server/telegram-connection")),
  ...(await import("../src/features/triggers/server/paused-schedules")),
  ...(await import("../src/features/executions/lib/start-workflow")),
  ...(await import("../src/features/workflows/server/save-graph")),
  ...(await import("../src/features/credentials/lib/credential-value")),
});

const PREFIX = "apptrig-";
const FEED = "http://93.184.216.34/feed";
let feedItems: string[] = [];
let feedStatus = 200;
const feedRequests: http.IncomingHttpHeaders[] = [];
const server = http.createServer((request, response) => {
  feedRequests.push(request.headers);
  const etag = `"${feedItems.length}"`;
  if (request.headers["if-none-match"] === etag) {
    response.writeHead(304);
    response.end();
    return;
  }
  response.writeHead(feedStatus, { etag });
  response.end(
    `<rss><channel><title>News</title>${feedItems
      .map((id) => `<item><guid>${id}</guid><title>${id}</title></item>`)
      .join("")}</channel></rss>`,
  );
});
const originalRequest = http.request;
const originalFetch = globalThis.fetch;

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  http.request = ((_url: URL, init: object, done: never) =>
    originalRequest(
      `http://127.0.0.1:${port}/`,
      { ...init, lookup: undefined },
      done,
    )) as never;
});

after(async () => {
  http.request = originalRequest;
  globalThis.fetch = originalFetch;
  server.close();
  if (!url) return;
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: PREFIX } } });
  await prisma.$disconnect();
});

const createUser = async () => {
  const { prisma } = await load();
  const id = `${PREFIX}${randomUUID()}`;
  await prisma.user.create({
    data: { id, name: "Test", email: `${id}@test.dev` },
  });
  return id;
};

const createWorkflow = async (
  userId: string,
  type: "RSS_TRIGGER" | "WORKFLOW_FAILED_TRIGGER" | "TELEGRAM_TRIGGER",
  data: object = {},
  name = "Test",
) => {
  const { prisma } = await load();
  const { id, nodes } = await prisma.workflow.create({
    data: {
      name,
      userId,
      nodes: { create: { name: type, type, position: { x: 0, y: 0 }, data } },
    },
    include: { nodes: true },
  });
  return { workflowId: id, nodeId: nodes[0].id };
};

const readData = async (id: string) => {
  const { prisma } = await load();
  const node = await prisma.node.findUniqueOrThrow({ where: { id } });
  return node.data as Record<string, never>;
};

const schedule = {
  rule: { mode: "minutes", every: 15 },
  timezone: "UTC",
  active: true,
  activatedAt: "2026-12-01T00:00:00.000Z",
};
const slotAt = (index: number) =>
  Date.parse("2026-12-23T10:00:00Z") + index * 15 * 60_000;

test("a feed runs once per new item and never floods", options, async () => {
  const { prisma, runFeedSlot } = await load();
  feedItems = ["a", "b"];
  const { workflowId, nodeId } = await createWorkflow(
    await createUser(),
    "RSS_TRIGGER",
    { feedUrl: FEED, schedule },
  );
  const check = (index: number) => runFeedSlot({ nodeId, slot: slotAt(index) });
  const titles = async () =>
    (
      await prisma.execution.findMany({
        where: { workflowId },
        orderBy: { startedAt: "asc" },
      })
    ).map(({ output }) => (output as { rss: { title: string } }).rss.title);

  assert.equal(await check(0), "started");
  assert.deepEqual(await titles(), []);

  assert.equal(await check(1), "nothing new");
  assert.equal(feedRequests.at(-1)?.["if-none-match"], '"2"');

  feedItems = ["d", "c", ...feedItems];
  const outcomes = await Promise.all(Array.from({ length: 6 }, () => check(2)));
  assert.equal(outcomes.filter((outcome) => outcome === "ran").length, 1);
  assert.deepEqual(await titles(), ["c", "d"]);
  assert.equal(await check(2), "duplicate");

  feedItems = [
    ...Array.from({ length: 13 }, (_, index) => `n${13 - index}`),
    ...feedItems,
  ];
  await check(3);
  assert.equal((await titles()).length, 12);
  await check(4);
  assert.equal((await titles()).length, 15);
  assert.equal((await titles()).at(-1), "n13");
  assert.equal(await check(5), "nothing new");
  assert.equal(new Set(await titles()).size, 15);
});

test("a lost memory doesn't run old items again", options, async () => {
  const { prisma, runFeedSlot } = await load();
  feedItems = ["one"];
  const { workflowId, nodeId } = await createWorkflow(
    await createUser(),
    "RSS_TRIGGER",
    { feedUrl: FEED, schedule, feedState: { seen: [] } },
  );
  await runFeedSlot({ nodeId, slot: slotAt(0) });
  await prisma.execution.updateMany({
    where: { workflowId },
    data: { status: "FAILED", completedAt: new Date(0) },
  });
  await prisma.$executeRaw`UPDATE "Node" SET "data" = "data" || '{"feedState":{"seen":[]}}'::jsonb WHERE "id" = ${nodeId}`;
  assert.equal(await runFeedSlot({ nodeId, slot: slotAt(1) }), "nothing new");
  assert.equal(await prisma.execution.count({ where: { workflowId } }), 1);
});

test("a broken feed says so and recovers", options, async () => {
  const { runFeedSlot } = await load();
  feedItems = ["x"];
  const { nodeId } = await createWorkflow(await createUser(), "RSS_TRIGGER", {
    feedUrl: FEED,
    schedule,
    feedState: { seen: ["keep"] },
  });
  feedStatus = 404;
  assert.equal(await runFeedSlot({ nodeId, slot: slotAt(0) }), "failed");
  const { feedCheck, feedState } = await readData(nodeId);
  assert.match((feedCheck as { problem: string }).problem, /no feed at this/);
  assert.deepEqual((feedState as { seen: string[] }).seen, ["keep"]);
  feedStatus = 200;
  assert.equal(await runFeedSlot({ nodeId, slot: slotAt(1) }), "ran");
  const { feedCheck: fixed } = await readData(nodeId);
  assert.equal((fixed as { problem?: string }).problem, undefined);
});

test("feeds share the limit for schedules", options, async () => {
  const { saveWorkflowGraph, findSchedulesOverFreeLimit } = await load();
  const userId = await createUser();
  const { workflowId } = await createWorkflow(userId, "RSS_TRIGGER");
  const save = (count: number, limit?: number) =>
    saveWorkflowGraph({
      userId,
      workflowId,
      nodes: Array.from({ length: count }, (_, index) => ({
        id: `${workflowId}-${index}`,
        type: index % 2 ? "RSS_TRIGGER" : "SCHEDULE_TRIGGER",
        position: { x: 0, y: 0 },
        data: { schedule, feedUrl: FEED },
      })),
      edges: [],
      getScheduleLimit: limit === undefined ? undefined : async () => limit,
    });
  await assert.rejects(save(6), /RSS feeds count as schedules/);
  await save(7, 50);
  assert.equal((await findSchedulesOverFreeLimit(userId)).length, 2);
});

const failRun = async (userId: string, hops?: number) => {
  const { prisma, startTriggeredWorkflow } = await load();
  const { id, nodes } = await prisma.workflow.create({
    data: {
      name: "Orders",
      userId,
      nodes: {
        create: [
          { name: "w", type: "WEBHOOK_TRIGGER", position: {}, data: {} },
          {
            name: "h",
            type: "HTTP_REQUEST",
            position: {},
            data: {
              variableName: "getOrders",
              method: "GET",
              endpoint: "http://127.0.0.1/",
            },
          },
        ],
      },
    },
    include: { nodes: true },
  });
  const [trigger, step] = ["WEBHOOK_TRIGGER", "HTTP_REQUEST"].map(
    (type) => nodes.find((node) => node.type === type)?.id ?? "",
  );
  await prisma.connection.create({
    data: { workflowId: id, fromNodeId: trigger, toNodeId: step },
  });
  const { executionId, run } = await startTriggeredWorkflow(id, {
    initialData: {},
    eventId: randomUUID(),
    startNodeId: trigger,
    hops,
  });
  await run();
  return { workflowId: id, executionId };
};

const waitForRuns = async (workflowId: string, count: number) => {
  const { prisma } = await load();
  for (let attempt = 0; attempt < 40; attempt++) {
    const runs = await prisma.execution.findMany({
      where: { workflowId, status: { not: "RUNNING" } },
    });
    if (runs.length >= count) return runs;
    await sleep(50);
  }
  return prisma.execution.findMany({ where: { workflowId } });
};

test("a failure starts the workflows that watch it", options, async () => {
  const userId = await createUser();
  const all = await createWorkflow(userId, "WORKFLOW_FAILED_TRIGGER");
  const other = await createWorkflow(userId, "WORKFLOW_FAILED_TRIGGER", {
    workflowIds: ["another"],
  });
  const stranger = await createWorkflow(
    await createUser(),
    "WORKFLOW_FAILED_TRIGGER",
  );
  const { workflowId, executionId } = await failRun(userId);

  const [run] = await waitForRuns(all.workflowId, 1);
  const { failure } = run.output as { failure: Record<string, string> };
  assert.equal(run.status, "SUCCESS");
  assert.equal(failure.workflowName, "Orders");
  assert.equal(failure.step, "HTTP Request (getOrders)");
  assert.match(failure.error, /private/);
  assert.equal(
    failure.runUrl,
    `https://m9m.example.com/executions/${executionId}`,
  );
  await sleep(200);
  assert.equal((await waitForRuns(all.workflowId, 1)).length, 1);
  assert.equal((await waitForRuns(workflowId, 1)).length, 1);
  assert.equal((await waitForRuns(other.workflowId, 0)).length, 0);
  assert.equal((await waitForRuns(stranger.workflowId, 0)).length, 0);
});

test("alerts that fail themselves never go in circles", options, async () => {
  const { prisma } = await load();
  const userId = await createUser();
  const watchers = [];
  for (let count = 0; count < 2; count++) {
    const watcher = await createWorkflow(userId, "WORKFLOW_FAILED_TRIGGER");
    const step = await prisma.node.create({
      data: {
        workflowId: watcher.workflowId,
        name: "h",
        type: "HTTP_REQUEST",
        position: {},
        data: {},
      },
    });
    await prisma.connection.create({
      data: {
        workflowId: watcher.workflowId,
        fromNodeId: watcher.nodeId,
        toNodeId: step.id,
      },
    });
    watchers.push(watcher);
  }
  await failRun(userId);
  for (const { workflowId } of watchers) await waitForRuns(workflowId, 1);
  await sleep(500);
  for (const { workflowId } of watchers) {
    const runs = await waitForRuns(workflowId, 1);
    assert.deepEqual(
      runs.map(({ status }) => status),
      ["FAILED"],
    );
  }

  await failRun(userId, 5);
  await sleep(500);
  const { workflowId } = watchers[0];
  assert.equal((await waitForRuns(workflowId, 1)).length, 1);
});

test("failures of queued runs are announced too", options, async () => {
  const { prisma } = await load();
  const { executeWorkflow } = await import("../src/inngest/functions");
  const userId = await createUser();
  const { workflowId } = await failRun(userId);
  const watcher = await createWorkflow(userId, "WORKFLOW_FAILED_TRIGGER");
  const trigger = await prisma.node.findFirstOrThrow({
    where: { workflowId, type: "WEBHOOK_TRIGGER" },
  });
  const { fn } = executeWorkflow as unknown as {
    fn: (input: object) => Promise<unknown>;
  };
  await fn({
    event: {
      id: randomUUID(),
      data: { workflowId, startNodeId: trigger.id, initialData: {} },
    },
    step: { run: async (_id: string, work: () => unknown) => await work() },
  });
  const [run] = await waitForRuns(watcher.workflowId, 1);
  const { failure } = run.output as { failure: Record<string, string> };
  assert.equal(failure.step, "HTTP Request (getOrders)");
});

const TOKEN = `987654321:${"AAE".repeat(12)}`;

const stubTelegram = () => {
  const state = { url: "", secret: "", calls: [] as string[] };
  globalThis.fetch = async (input, init = {}) => {
    const method = String(input).split("/").pop() ?? "";
    const body = JSON.parse(String(init.body));
    state.calls.push(method);
    const results: Record<string, () => unknown> = {
      getMe: () => ({ username: "my_bot" }),
      getWebhookInfo: () => ({ url: state.url }),
      setWebhook: () => {
        assert.deepEqual(body.allowed_updates, ["message"]);
        state.url = body.url;
        state.secret = body.secret_token;
        return true;
      },
      deleteWebhook: () => {
        state.url = "";
        return true;
      },
    };
    return Response.json({ ok: true, result: results[method]() });
  };
  return state;
};

test("one bot belongs to one workflow at a time", options, async () => {
  const {
    prisma,
    storeCredentialValue,
    connectTelegram,
    disconnectTelegram,
    getTelegramConnection,
    getTelegramWebhookUrl,
    saveWorkflowGraph,
  } = await load();
  const telegram = stubTelegram();
  const userId = await createUser();
  const credential = await prisma.credential.create({
    data: {
      userId,
      name: "Bot",
      type: "TELEGRAM",
      value: storeCredentialValue(TOKEN),
    },
  });
  const first = {
    ...(await createWorkflow(userId, "TELEGRAM_TRIGGER", {}, "First")),
    userId,
  };
  const second = {
    ...(await createWorkflow(userId, "TELEGRAM_TRIGGER", {}, "Second")),
    userId,
  };
  const connect = (node: typeof first, takeOver = false) =>
    connectTelegram({ ...node, credentialId: credential.id, takeOver });

  assert.equal((await connect(first)).status, "connected");
  assert.equal(
    telegram.url,
    getTelegramWebhookUrl(first.workflowId, first.nodeId),
  );
  assert.match(telegram.secret, /^[A-Za-z0-9_-]{32}$/);
  assert.equal((await getTelegramConnection(first)).botUsername, "my_bot");
  const { secret } = await readData(first.nodeId);
  assert.notEqual(secret, telegram.secret);

  assert.deepEqual(await connect(second), {
    status: "in_use",
    botUsername: "my_bot",
    workflowName: "First",
  });
  assert.equal((await connect(second, true)).status, "connected");
  assert.equal((await getTelegramConnection(first)).connectedAt, null);
  assert.ok((await getTelegramConnection(second)).connectedAt);

  await disconnectTelegram(first);
  assert.notEqual(telegram.url, "");
  await saveWorkflowGraph({
    ...second,
    nodes: [
      {
        id: "x".concat(second.nodeId),
        type: "INITIAL",
        position: { x: 0, y: 0 },
      },
    ],
    edges: [],
  });
  for (let count = 0; count < 40 && telegram.url; count++) await sleep(50);
  assert.equal(telegram.url, "");

  telegram.url = "https://other.example/hook";
  const taken = await connect(first);
  assert.equal(taken.status, "in_use");
  assert.equal(telegram.url, "https://other.example/hook");
  await connect(first, true);

  await prisma.credential.update({
    where: { id: credential.id },
    data: { value: storeCredentialValue(TOKEN.replace("987", "123")) },
  });
  assert.equal((await getTelegramConnection(first)).connectedAt, null);
});

test("a stranger's bot credential can't be used", options, async () => {
  const { prisma, storeCredentialValue, connectTelegram } = await load();
  stubTelegram();
  const credential = await prisma.credential.create({
    data: {
      userId: await createUser(),
      name: "Bot",
      type: "TELEGRAM",
      value: storeCredentialValue(TOKEN),
    },
  });
  const userId = await createUser();
  const node = await createWorkflow(userId, "TELEGRAM_TRIGGER");
  await assert.rejects(
    connectTelegram({
      ...node,
      userId,
      credentialId: credential.id,
      takeOver: true,
    }),
    /removed from your credentials/,
  );
});
