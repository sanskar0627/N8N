import assert from "node:assert/strict";
import test, { after } from "node:test";
import { startWorkflowDirect } from "../src/features/executions/lib/direct-executor";
import {
  claimExecution,
  finishExecution,
  reapAbandonedExecutions,
} from "../src/features/executions/lib/execution-store";
import {
  type StatusMessage,
  subscribeToWorkflow,
} from "../src/features/executions/lib/status-bus";
import prisma from "../src/lib/db";

const testDatabase = process.env.TEST_DATABASE_URL;
const options = {
  skip: !testDatabase || process.env.DATABASE_URL !== testDatabase,
};
const userId = `test-${process.pid}-${Date.now()}`;

const createWorkflow = async (
  nodes: Array<{ key: string; type: string; data?: object }>,
  connections: Array<[string, string]>,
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
    data: connections.map(([from, to]) => ({
      workflowId: id,
      fromNodeId: nodeId(from),
      toNodeId: nodeId(to),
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
    const error = "HTTP Request node: Endpoint host is not allowed.";
    assert.equal(row.status, "FAILED");
    assert.equal(row.error, error);
    assert.deepEqual(row.output, {
      form: { name: "Ada", token: "[redacted]" },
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
