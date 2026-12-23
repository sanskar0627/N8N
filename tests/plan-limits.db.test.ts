import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before } from "node:test";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) process.env.DATABASE_URL = url;
process.env.ENCRYPTION_KEY ??= "a-test-encryption-key";
process.env.BETTER_AUTH_SECRET ??= "a-test-secret";
process.env.POLAR_ACCESS_TOKEN = "test";
delete process.env.INNGEST_DEV;

const DAY = 24 * 60 * 60_000;
const SLOT = Date.parse("2026-12-23T10:00:00Z");

const plans = new Map<string, "active" | "inactive" | "unknown">();
const lookups: string[] = [];

const keepRunning = setInterval(() => {}, 1_000);
after(() => clearInterval(keepRunning));

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/lib/polar")),
  ...(await import("../src/lib/polar-customer")),
  ...(await import("../src/features/executions/lib/run-history")),
  ...(await import("../src/features/triggers/lib/scheduler")),
  ...(await import("../src/features/triggers/server/paused-schedules")),
  ...(await import("../src/features/triggers/server/routers")),
  ...(await import("../src/trpc/init")),
});

const setPlan = async (
  userId: string,
  plan: "active" | "inactive" | "unknown",
) => {
  plans.set(userId, plan);
  (await load()).customerStates.forget(userId);
};

const schedule = (day: number, active = true) => ({
  rule: { mode: "hourly", minute: 0 },
  timezone: "UTC",
  active,
  activatedAt: `2026-12-0${day}T00:00:00.000Z`,
});

const createUser = async (scheduleCount = 0) => {
  const { prisma } = await load();
  const user = await prisma.user.create({
    data: {
      id: `limits-${randomUUID()}`,
      name: "Test",
      email: `${randomUUID()}@test.dev`,
    },
  });
  const workflow = await prisma.workflow.create({
    data: { name: "Test", userId: user.id },
  });
  const nodeIds: string[] = [];
  for (let day = scheduleCount; day >= 1; day--) {
    const node = await prisma.node.create({
      data: {
        workflowId: workflow.id,
        name: "Schedule",
        type: "SCHEDULE_TRIGGER",
        position: { x: 0, y: 0 },
        data: { schedule: schedule(day) },
      },
    });
    nodeIds.unshift(node.id);
  }
  return { user, workflowId: workflow.id, nodeIds };
};

const callTriggers = async (user: { id: string; email: string }) => {
  const { triggersRouter, createCallerFactory } = await load();
  return createCallerFactory(triggersRouter)({
    getSession: async () => ({ user, session: {} }) as never,
  });
};

const addRun = async (
  workflowId: string,
  daysAgo: number,
  status: "RUNNING" | "SUCCESS" | "FAILED" = "SUCCESS",
) => {
  const { prisma } = await load();
  const { id } = await prisma.execution.create({
    data: {
      workflowId,
      status,
      inngestEventId: randomUUID(),
      startedAt: new Date(Date.now() - daysAgo * DAY),
    },
  });
  return id;
};

const getRuns = async (workflowId: string) => {
  const { prisma } = await load();
  const runs = await prisma.execution.findMany({ where: { workflowId } });
  return runs.map(({ id }) => id).sort();
};

const removeUsers = async () => {
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: "limits-" } } });
};

before(async () => {
  if (!url) return;
  const { polarClient } = await load();
  polarClient.customers.getStateExternal = (async ({
    externalId,
  }: {
    externalId: string;
  }) => {
    lookups.push(externalId);
    const plan = plans.get(externalId) ?? "unknown";
    if (plan === "unknown") throw new Error("Polar is down");
    return {
      id: externalId,
      activeSubscriptions: plan === "active" ? [{ id: "sub" }] : [],
    };
  }) as never;
  await removeUsers();
});

after(async () => {
  if (!url) return;
  const { prisma } = await load();
  await removeUsers();
  await prisma.$disconnect();
});

test("keeps runs for 30 days on free and 90 on Pro", options, async () => {
  const { sweepRunHistory } = await load();
  const expected = new Map<string, string[]>();
  const recentOnly = await createUser();
  await setPlan(recentOnly.user.id, "inactive");
  expected.set(recentOnly.workflowId, [
    await addRun(recentOnly.workflowId, 29),
  ]);

  for (const plan of ["inactive", "active", "unknown"] as const) {
    const { user, workflowId } = await createUser();
    await setPlan(user.id, plan);
    const kept = [
      await addRun(workflowId, 1),
      await addRun(workflowId, 29.9),
      await addRun(workflowId, 40, "RUNNING"),
      await addRun(workflowId, 100, "RUNNING"),
    ];
    const middle = [
      await addRun(workflowId, 30.1),
      await addRun(workflowId, 60, "FAILED"),
      await addRun(workflowId, 89.9),
    ];
    await addRun(workflowId, 90.1);
    await addRun(workflowId, 400, "FAILED");
    expected.set(
      workflowId,
      [...kept, ...(plan === "inactive" ? [] : middle)].sort(),
    );
  }

  lookups.length = 0;
  const results = await Promise.all([
    sweepRunHistory({ pauseMs: 0, batchSize: 2 }),
    sweepRunHistory({ pauseMs: 0, batchSize: 2 }),
  ]);
  assert.ok(results.every(({ isComplete }) => isComplete));
  assert.ok(!lookups.includes(recentOnly.user.id));
  for (const [workflowId, runs] of expected) {
    assert.deepEqual(await getRuns(workflowId), runs);
  }
});

test("asks for no plan when only very old runs exist", options, async () => {
  const { sweepRunHistory } = await load();
  const { user, workflowId } = await createUser();
  await addRun(workflowId, 200);
  lookups.length = 0;
  await sweepRunHistory({ pauseMs: 0 });
  assert.deepEqual(await getRuns(workflowId), []);
  assert.ok(!lookups.includes(user.id));
});

test("a large cleanup is split over several sweeps", options, async () => {
  const { sweepRunHistory } = await load();
  const { workflowId } = await createUser();
  for (let count = 0; count < 5; count++) await addRun(workflowId, 200);
  const sweep = () =>
    sweepRunHistory({ pauseMs: 0, batchSize: 2, maxBatches: 1 });
  assert.deepEqual(await sweep(), { deleted: 2, isComplete: false });
  assert.deepEqual(await sweep(), { deleted: 2, isComplete: false });
  await sweep();
  assert.deepEqual(await sweep(), { deleted: 0, isComplete: true });
});

test("without billing set up no run is deleted early", options, async () => {
  const { sweepRunHistory } = await load();
  const { user, workflowId } = await createUser();
  await setPlan(user.id, "inactive");
  const run = await addRun(workflowId, 60);
  const token = process.env.POLAR_ACCESS_TOKEN;
  delete process.env.POLAR_ACCESS_TOKEN;
  try {
    await sweepRunHistory({ pauseMs: 0 });
  } finally {
    process.env.POLAR_ACCESS_TOKEN = token;
  }
  assert.deepEqual(await getRuns(workflowId), [run]);
});

test(
  "on free, the 5 schedules turned on first keep going",
  options,
  async () => {
    const { prisma, runScheduledSlot, findPausedSchedules } = await load();
    const { user, workflowId, nodeIds } = await createUser(7);
    const run = async (index: number, slot = SLOT) => {
      const outcome = await runScheduledSlot({ nodeId: nodeIds[index], slot });
      return outcome;
    };
    const getPaused = async () =>
      (await findPausedSchedules(user)).map(({ nodeId }) => nodeId);

    await setPlan(user.id, "inactive");
    assert.deepEqual(await getPaused(), nodeIds.slice(5));
    assert.equal(await run(4), "ran");
    assert.equal(await run(5), "paused");
    assert.equal(await run(6), "paused");
    assert.equal(
      await prisma.execution.count({
        where: {
          workflowId,
          inngestEventId: { startsWith: `schedule-${nodeIds[5]}` },
        },
      }),
      0,
    );
    const stored = await prisma.node.findUniqueOrThrow({
      where: { id: nodeIds[6] },
    });
    assert.deepEqual(stored.data, { schedule: schedule(7) });

    await setPlan(user.id, "active");
    assert.deepEqual(await getPaused(), []);
    assert.equal(await run(5), "ran");
  },
);

test("an unknown plan never pauses a schedule", options, async () => {
  const { runScheduledSlot, findPausedSchedules } = await load();
  const { user, nodeIds } = await createUser(6);
  await setPlan(user.id, "unknown");
  assert.deepEqual(await findPausedSchedules(user), []);
  assert.equal(
    await runScheduledSlot({ nodeId: nodeIds[5], slot: SLOT }),
    "ran",
  );
});

test("scheduled runs rarely ask for the plan", options, async () => {
  const { isSchedulePaused } = await load();
  const few = await createUser(5);
  const many = await createUser(6);
  await setPlan(few.user.id, "inactive");
  await setPlan(many.user.id, "inactive");
  lookups.length = 0;
  for (let count = 0; count < 4; count++) {
    assert.equal(await isSchedulePaused(few.user, few.nodeIds[4]), false);
    assert.equal(await isSchedulePaused(many.user, many.nodeIds[0]), false);
    assert.equal(await isSchedulePaused(many.user, many.nodeIds[5]), true);
  }
  assert.deepEqual(lookups, [many.user.id]);
});

test("editing a schedule keeps its place", options, async () => {
  const { findPausedSchedules } = await load();
  const { user, workflowId, nodeIds } = await createUser(6);
  await setPlan(user.id, "inactive");
  const triggers = await callTriggers(user);
  const save = (index: number, active: boolean) =>
    triggers.saveSchedule({
      workflowId,
      nodeId: nodeIds[index],
      schedule: {
        rule: { mode: "daily", time: "09:00" },
        timezone: "UTC",
        active,
      },
    });
  const getPaused = async () =>
    (await findPausedSchedules(user)).map(({ nodeId }) => nodeId);

  await save(0, true);
  await save(5, true);
  assert.deepEqual(await getPaused(), [nodeIds[5]]);

  await save(1, false);
  assert.deepEqual(await getPaused(), []);
  await assert.rejects(save(1, true), /5 schedules turned on/);
});
