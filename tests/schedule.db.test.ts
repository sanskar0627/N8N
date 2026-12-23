import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) process.env.DATABASE_URL = url;
process.env.ENCRYPTION_KEY ??= "a-test-encryption-key";
delete process.env.INNGEST_DEV;

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/features/triggers/lib/scheduler")),
  ...(await import("../src/features/triggers/server/test-event")),
  ...(await import("../src/features/triggers/lib/received-event")),
  ...(await import("../src/features/workflows/server/save-graph")),
});

const SLOT = Date.parse("2026-12-23T10:00:00Z");

const schedule = (active = true) => ({
  rule: { mode: "hourly", minute: 0 },
  timezone: "UTC",
  active,
  activatedAt: "2026-12-01T00:00:00.000Z",
});

const createWorkflow = async (
  type: "SCHEDULE_TRIGGER" | "WEBHOOK_TRIGGER",
  data: object,
) => {
  const { prisma } = await load();
  const userId = `sched-${randomUUID()}`;
  await prisma.user.create({
    data: { id: userId, name: "Test", email: `${userId}@test.dev` },
  });
  const workflow = await prisma.workflow.create({
    data: {
      name: "Test",
      userId,
      nodes: { create: { name: type, type, position: { x: 0, y: 0 }, data } },
    },
    include: { nodes: true },
  });
  return { userId, workflowId: workflow.id, nodeId: workflow.nodes[0].id };
};

after(async () => {
  if (!url) return;
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: "sched-" } } });
  await prisma.$disconnect();
});

test("a slot runs once, even when tried many times", options, async () => {
  const { prisma, runScheduledSlot } = await load();
  const { workflowId, nodeId } = await createWorkflow("SCHEDULE_TRIGGER", {
    schedule: schedule(),
  });
  const outcomes = await Promise.all(
    Array.from({ length: 8 }, () => runScheduledSlot({ nodeId, slot: SLOT })),
  );
  assert.equal(outcomes.filter((outcome) => outcome === "ran").length, 1);

  await prisma.execution.updateMany({
    where: { workflowId },
    data: { status: "FAILED", completedAt: new Date(0) },
  });
  assert.equal(await runScheduledSlot({ nodeId, slot: SLOT }), "duplicate");

  const runs = await prisma.execution.findMany({ where: { workflowId } });
  assert.equal(runs.length, 1);
  assert.deepEqual(
    (runs[0].output as { schedule: { time: string } }).schedule.time,
    "10:00",
  );
});

test("skips a slot while the previous run is going", options, async () => {
  const { prisma, runScheduledSlot } = await load();
  const { workflowId, nodeId } = await createWorkflow("SCHEDULE_TRIGGER", {
    schedule: schedule(),
  });
  await prisma.execution.create({
    data: { workflowId, inngestEventId: `schedule-${nodeId}-before` },
  });
  assert.equal(await runScheduledSlot({ nodeId, slot: SLOT }), "overlap");
  await prisma.execution.updateMany({
    where: { workflowId },
    data: { status: "SUCCESS" },
  });
  assert.equal(await runScheduledSlot({ nodeId, slot: SLOT }), "ran");
});

test(
  "ignores slots of schedules that changed or are gone",
  options,
  async () => {
    const { runScheduledSlot } = await load();
    const off = await createWorkflow("SCHEDULE_TRIGGER", {
      schedule: schedule(false),
    });
    const run = (nodeId: string, slot = SLOT) =>
      runScheduledSlot({ nodeId, slot });
    assert.equal(await run(off.nodeId), "changed");
    assert.equal(await run("gone"), "changed");
    const on = await createWorkflow("SCHEDULE_TRIGGER", {
      schedule: schedule(),
    });
    assert.equal(await run(on.nodeId, SLOT + 60_000), "changed");
  },
);

test("limits schedules that are turned on", options, async () => {
  const { saveWorkflowGraph } = await load();
  const { userId, workflowId } = await createWorkflow("SCHEDULE_TRIGGER", {});
  const save = (count: number, limit?: number) =>
    saveWorkflowGraph({
      userId,
      workflowId,
      nodes: Array.from({ length: count }, () => ({
        id: randomUUID(),
        type: "SCHEDULE_TRIGGER",
        position: { x: 0, y: 0 },
        data: { schedule: schedule() },
      })),
      edges: [],
      getScheduleLimit: limit === undefined ? undefined : async () => limit,
    });
  await save(5);
  await assert.rejects(save(6), /5 schedules turned on at once on the free/);
  await save(6, 50);
});

test("turning steps into schedules counts too", options, async () => {
  const { prisma, saveWorkflowGraph } = await load();
  const { userId, workflowId } = await createWorkflow("SCHEDULE_TRIGGER", {});
  const ids = Array.from({ length: 6 }, () => randomUUID());
  const save = (type: string) =>
    saveWorkflowGraph({
      userId,
      workflowId,
      nodes: ids.map((id) => ({
        id,
        type,
        position: { x: 0, y: 0 },
        data: { schedule: schedule() },
      })),
      edges: [],
    });
  await save("MANUAL_TRIGGER");
  await assert.rejects(save("SCHEDULE_TRIGGER"), /5 schedules turned on/);
  assert.equal(
    await prisma.node.count({
      where: { workflowId, type: "SCHEDULE_TRIGGER" },
    }),
    0,
  );
});

test("tests use the newest data, then an example", options, async () => {
  const { prisma, getTestEvent, recordReceivedEvent } = await load();
  const { workflowId, nodeId } = await createWorkflow("WEBHOOK_TRIGGER", {
    secret: "keep",
  });
  const read = async () => {
    const event = await getTestEvent(workflowId, nodeId);
    const { body } = event.data.webhook as { body: { n?: number } };
    return [event.source, body.n];
  };
  assert.deepEqual(await read(), ["example", undefined]);

  await recordReceivedEvent({
    workflowId,
    nodeId,
    isTest: true,
    data: { webhook: { body: { n: 1, password: "p" } } },
  });
  assert.deepEqual(await read(), ["last", 1]);

  await prisma.execution.create({
    data: {
      workflowId,
      inngestEventId: randomUUID(),
      status: "SUCCESS",
      startedAt: new Date(Date.now() + 1_000),
      output: { webhook: { body: { n: 2 } } },
    },
  });
  assert.deepEqual(await read(), ["last", 2]);

  const { data } = await prisma.node.findUniqueOrThrow({
    where: { id: nodeId },
  });
  assert.equal((data as { secret: string }).secret, "keep");
  assert.ok(!JSON.stringify(data).includes('"p"'));
});
