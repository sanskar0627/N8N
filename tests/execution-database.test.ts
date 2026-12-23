import assert from "node:assert/strict";
import test, { after } from "node:test";
import { startWorkflowDirect } from "../src/features/executions/lib/direct-executor";
import {
  claimExecution,
  finishExecution,
  reapAbandonedExecutions,
} from "../src/features/executions/lib/execution-store";
import {
  MAX_HELD_PER_USER,
  openRunData,
  TOO_MUCH_DATA_MESSAGE,
} from "../src/features/executions/lib/run-data";
import {
  type StatusMessage,
  subscribeToWorkflow,
} from "../src/features/executions/lib/status-bus";
import { executeWorkflow } from "../src/inngest/functions";
import prisma from "../src/lib/db";

const testDatabase = process.env.TEST_DATABASE_URL;
const options = {
  skip: !testDatabase || process.env.DATABASE_URL !== testDatabase,
};
const userId = `test-${process.pid}-${Date.now()}`;

const createWorkflow = async (
  nodes: Array<{ key: string; type: string; data?: object }>,
  connections: Array<[string, string, string?]>,
) => {
  await prisma.user.upsert({
    where: { id: userId },
    create: { id: userId, name: "Test", email: `${userId}@test.dev` },
    update: {},
  });
  const { id } = await prisma.workflow.create({ data: { name: "t", userId } });
  const nodeId = (key: string) => `${id}-${key}`;
  await prisma.node.createMany({
    data: nodes.map(({ key, type, data = {} }) => ({
      id: nodeId(key),
      workflowId: id,
      name: type,
      type: type as "SLACK",
      position: {},
      data,
    })),
  });
  await prisma.connection.createMany({
    data: connections.map(([from, to, fromOutput]) => ({
      workflowId: id,
      fromNodeId: nodeId(from),
      toNodeId: nodeId(to),
      ...(fromOutput ? { fromOutput } : {}),
    })),
  });
  return { id, nodeId };
};

after(async () => {
  if (!options.skip) {
    await prisma.user.deleteMany({ where: { id: userId } });
  }
  await prisma.$disconnect();
});

test("one of many concurrent deliveries claims an event", options, async () => {
  const { id } = await createWorkflow([], []);
  const eventId = `event-${id}`;
  const deliver = () =>
    Promise.all(Array.from({ length: 20 }, () => claimExecution(id, eventId)));

  const first = await deliver();
  assert.equal(first.filter((claim) => claim.claimed).length, 1);
  assert.equal(new Set(first.map((claim) => claim.executionId)).size, 1);

  const { executionId } = first[0];
  await finishExecution(executionId, { context: {}, error: new Error("x") });
  assert.equal(
    (await deliver()).some((claim) => claim.claimed),
    false,
  );

  await prisma.execution.update({
    where: { id: executionId },
    data: { completedAt: new Date(Date.now() - 60_000) },
  });
  const retry = await deliver();
  assert.equal(retry.filter((claim) => claim.claimed).length, 1);

  await finishExecution(executionId, { context: { a: 1 } });
  assert.equal(
    (await deliver()).some((claim) => claim.claimed),
    false,
  );
});

test("closes runs left behind by a dead process", options, async () => {
  const { id } = await createWorkflow([], []);
  const row = (eventId: string, startedAt: Date) =>
    prisma.execution.create({
      data: { workflowId: id, inngestEventId: `${id}-${eventId}`, startedAt },
    });
  const old = await row("old", new Date(Date.now() - 60 * 60_000));
  const recent = await row("recent", new Date());

  await reapAbandonedExecutions();
  const status = async (rowId: string) =>
    prisma.execution.findUniqueOrThrow({ where: { id: rowId } });
  assert.equal((await status(old.id)).status, "FAILED");
  assert.match((await status(old.id)).error ?? "", /interrupted/);
  assert.equal((await status(recent.id)).status, "RUNNING");
});

test(
  "a failed step ends the run and keeps earlier output",
  options,
  async () => {
    const { id, nodeId } = await createWorkflow(
      [
        { key: "t", type: "MANUAL_TRIGGER" },
        {
          key: "bad",
          type: "HTTP_REQUEST",
          data: {
            variableName: "bad",
            method: "GET",
            endpoint: "http://127.0.0.1/",
          },
        },
        { key: "next", type: "SLACK", data: { variableName: "next" } },
      ],
      [
        ["t", "bad"],
        ["bad", "next"],
      ],
    );
    const events: StatusMessage[] = [];
    const unsubscribe = subscribeToWorkflow(id, (event) => events.push(event));

    const { executionId, run } = await startWorkflowDirect(id, undefined, {
      initialData: { form: { name: "Ada", token: "abc" } },
    });
    await Promise.all([run(), run()]);
    unsubscribe();

    const row = await prisma.execution.findUniqueOrThrow({
      where: { id: executionId },
    });
    const error =
      "HTTP Request step: This address is private, so it can't be reached from here.";
    assert.equal(row.status, "FAILED");
    assert.equal(row.error, error);
    assert.deepEqual(row.output, {
      form: { name: "Ada", token: "[redacted]" },
      _failed: { [nodeId("bad")]: error },
    });
    assert.deepEqual(events, [
      { type: "execution", executionId, status: "RUNNING" },
      { type: "node", executionId, nodeId: nodeId("t"), status: "loading" },
      { type: "node", executionId, nodeId: nodeId("t"), status: "success" },
      { type: "node", executionId, nodeId: nodeId("bad"), status: "loading" },
      {
        type: "node",
        executionId,
        nodeId: nodeId("bad"),
        status: "error",
        error,
      },
      { type: "execution", executionId, status: "FAILED", error },
    ]);
  },
);

test("run survives the workflow being deleted", options, async () => {
  const { id } = await createWorkflow(
    [
      { key: "t", type: "MANUAL_TRIGGER" },
      { key: "s", type: "SLACK" },
    ],
    [["t", "s"]],
  );
  const { run } = await startWorkflowDirect(id);
  await prisma.workflow.delete({ where: { id } });
  await run();
});

const check = (name: string, value: string, compare: string) => ({
  key: name,
  type: "CONDITION",
  data: {
    variableName: name,
    match: "all",
    rules: [{ value, operator: "is", compare }],
  },
});

const runAndRead = async (
  workflow: Awaited<ReturnType<typeof createWorkflow>>,
  initialData = {},
) => {
  const statuses = new Map<string, string>();
  const unsubscribe = subscribeToWorkflow(workflow.id, (event) => {
    if (event.type === "node") {
      const key = event.nodeId.slice(workflow.id.length + 1);
      statuses.set(key, event.branch ?? event.status);
    }
  });
  const { executionId, run } = await startWorkflowDirect(
    workflow.id,
    undefined,
    { initialData },
  );
  await run();
  unsubscribe();
  const row = await prisma.execution.findUniqueOrThrow({
    where: { id: executionId },
  });
  return { row, statuses: Object.fromEntries(statuses) };
};

test("nested conditions run one path and join once", options, async () => {
  const workflow = await createWorkflow(
    [
      { key: "t", type: "MANUAL_TRIGGER" },
      check("outer", "{{plan}}", "PRO"),
      check("inner", "{{seats}}", "5.0"),
      check("unpaid", "{{plan}}", "free"),
      check("join", "{{inner.matched}}", "no"),
    ],
    [
      ["t", "outer", "main"],
      ["outer", "inner", "yes"],
      ["outer", "unpaid", "no"],
      ["inner", "join", "yes"],
      ["inner", "join", "no"],
      ["unpaid", "join", "yes"],
    ],
  );

  const paid = await runAndRead(workflow, { plan: "pro", seats: 7 });
  assert.equal(paid.row.status, "SUCCESS");
  assert.deepEqual(paid.statuses, {
    t: "success",
    outer: "yes",
    inner: "no",
    unpaid: "skipped",
    join: "yes",
  });
  assert.deepEqual(paid.row.output, {
    plan: "pro",
    seats: 7,
    outer: { result: true, matched: "yes" },
    inner: { result: false, matched: "no" },
    join: { result: true, matched: "yes" },
    _skipped: ["unpaid"],
  });

  const other = await runAndRead(workflow, { plan: "team" });
  assert.equal(other.row.status, "SUCCESS");
  assert.deepEqual(other.statuses, {
    t: "success",
    outer: "no",
    inner: "skipped",
    unpaid: "no",
    join: "skipped",
  });
});

test("a failure on the chosen path fails the run", options, async () => {
  const workflow = await createWorkflow(
    [
      { key: "t", type: "MANUAL_TRIGGER" },
      check("c", "a", "a"),
      { key: "bad", type: "SLACK", data: { variableName: "bad" } },
      { key: "other", type: "SLACK", data: { variableName: "other" } },
    ],
    [
      ["t", "c"],
      ["c", "bad", "yes"],
      ["c", "other", "no"],
    ],
  );
  const { row, statuses } = await runAndRead(workflow);
  assert.equal(row.status, "FAILED");
  assert.deepEqual(statuses, {
    t: "success",
    c: "yes",
    bad: "error",
    other: "skipped",
  });
  assert.deepEqual((row.output as { _skipped: string[] })._skipped, ["other"]);
});

test("four slow steps take as long as one", options, async () => {
  const keys = ["a", "b", "c", "d"];
  const workflow = await createWorkflow(
    [
      { key: "t", type: "MANUAL_TRIGGER" },
      ...keys.map((key) => ({
        key,
        type: "WAIT",
        data: { variableName: key, seconds: 1 },
      })),
      {
        key: "bad",
        type: "SLACK",
        data: { variableName: "bad" },
      },
      check("end", "a", "a"),
    ],
    [
      ...keys.map((key): [string, string] => ["t", key]),
      ["t", "bad"],
      ["a", "end"],
    ],
  );
  const startedAt = Date.now();
  const { row, statuses } = await runAndRead(workflow);
  assert.ok(Date.now() - startedAt < 2_500);
  assert.equal(row.status, "FAILED");
  assert.deepEqual(statuses, {
    t: "success",
    a: "success",
    b: "success",
    c: "success",
    d: "success",
    bad: "error",
  });
  const { _failed, ...output } = row.output as Record<string, object>;
  assert.deepEqual(Object.keys(output).sort(), keys);
  assert.deepEqual(Object.keys(_failed), [workflow.nodeId("bad")]);
});

test(
  "the queued engine follows the same path when steps are replayed",
  options,
  async () => {
    const workflow = await createWorkflow(
      [
        { key: "t", type: "MANUAL_TRIGGER" },
        check("c", "{{plan}}", "pro"),
        check("yes", "a", "a"),
        check("no", "a", "a"),
        check("join", "{{no.matched}}", "yes"),
      ],
      [
        ["t", "c"],
        ["c", "yes", "yes"],
        ["c", "no", "no"],
        ["yes", "join", "yes"],
        ["no", "join", "yes"],
      ],
    );
    const saved = new Map<string, unknown>();
    let pause = () => {};
    const step = {
      run: async (id: string, work: () => unknown) => {
        if (saved.has(id)) return saved.get(id);
        const result = await work();
        saved.set(id, JSON.parse(JSON.stringify(result ?? null)));
        pause();
        return new Promise(() => {});
      },
    };
    const { fn } = executeWorkflow as unknown as {
      fn: (input: object) => Promise<{ executionId: string }>;
    };
    const event = {
      id: `replay-${workflow.id}`,
      data: { workflowId: workflow.id, initialData: { plan: "free" } },
    };

    const replay = async (): Promise<string> => {
      const paused = new Promise<null>((resolve) => {
        pause = () => resolve(null);
      });
      const finished = await Promise.race([fn({ event, step }), paused]);
      return finished?.executionId ?? replay();
    };
    const { status, output } = await prisma.execution.findUniqueOrThrow({
      where: { id: await replay() },
    });
    assert.equal(status, "SUCCESS");
    assert.deepEqual(output, {
      plan: "free",
      c: { result: false, matched: "no" },
      no: { result: true, matched: "yes" },
      join: { result: true, matched: "yes" },
      _skipped: ["yes"],
    });
    assert.equal(
      [...saved.keys()].some((id) => /-yes$|^fail/.test(id)),
      false,
    );
  },
);

test("a run stops when its owner holds too much data", options, async () => {
  const workflow = await createWorkflow(
    [
      { key: "t", type: "MANUAL_TRIGGER" },
      {
        key: "s",
        type: "SET_DATA",
        data: { variableName: "s", mode: "text", content: "a".repeat(2_000) },
      },
    ],
    [["t", "s"]],
  );
  const other = openRunData(userId);
  assert.ok(other.hold("a".repeat(MAX_HELD_PER_USER - 1_000)));
  const stopped = await runAndRead(workflow);
  assert.equal(stopped.row.status, "FAILED");
  assert.equal(stopped.row.error, TOO_MUCH_DATA_MESSAGE);
  assert.equal(stopped.statuses.s, "error");

  const refused = await runAndRead(workflow, { webhook: "a".repeat(2_000) });
  assert.equal(refused.row.status, "FAILED");
  assert.deepEqual(refused.statuses, {});

  other.release();
  assert.equal((await runAndRead(workflow)).row.status, "SUCCESS");
});
