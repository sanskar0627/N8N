import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { splitWorkflowBundle } from "../src/features/workflows/lib/workflow-file";
import { findWorkflowTemplate } from "../src/features/workflows/templates";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) process.env.DATABASE_URL = url;

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/features/account/server/shell")),
  ...(await import("../src/features/account/server/sessions")),
  ...(await import("../src/features/home/server/overview")),
  ...(await import("../src/features/workflows/server/create-workflow")),
  ...(await import("../src/features/workflows/server/workflow-file")),
});

const createUser = async () => {
  const { prisma } = await load();
  const id = `hub-${randomUUID()}`;
  return prisma.user.create({
    data: { id, name: "Test", email: `${id}@test.dev` },
  });
};

const addWorkflow = async (
  user: Awaited<ReturnType<typeof createUser>>,
  templateId: string,
) => {
  const { createWorkflow, prepareTemplate } = await load();
  const template = findWorkflowTemplate(templateId);
  assert.ok(template);
  return createWorkflow(user, prepareTemplate(user.id, template));
};

const addRun = async (
  workflowId: string,
  status: "SUCCESS" | "FAILED",
  startedAt: Date,
) => {
  const { prisma } = await load();
  return prisma.execution.create({
    data: {
      workflowId,
      status,
      startedAt,
      completedAt: new Date(startedAt.getTime() + 2000),
      inngestEventId: randomUUID(),
      error: status === "FAILED" ? "Broken" : null,
    },
  });
};

after(async () => {
  if (!url) return;
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: "hub-" } } });
  await prisma.$disconnect();
});

test("home and sidebar only show a person's own work", options, async () => {
  const { prisma, getHomeOverview, getShell } = await load();
  const [user, stranger] = [await createUser(), await createUser()];
  const now = Date.now();
  const rates = await addWorkflow(user, "exchange-rates");
  const daily = await addWorkflow(user, "daily-news");
  const theirs = await addWorkflow(stranger, "exchange-rates");

  await addRun(rates.id, "SUCCESS", new Date(now - 60_000));
  await addRun(rates.id, "FAILED", new Date(now - 30_000));
  await addRun(rates.id, "SUCCESS", new Date(now - 9 * 86_400_000));
  await addRun(theirs.id, "SUCCESS", new Date(now - 1000));

  const trigger = await prisma.node.findFirstOrThrow({
    where: { workflowId: daily.id, type: "SCHEDULE_TRIGGER" },
  });
  await prisma.node.update({
    where: { id: trigger.id },
    data: {
      data: {
        schedule: {
          rule: { mode: "hourly", minute: 0 },
          timezone: "UTC",
          active: true,
          activatedAt: new Date(now).toISOString(),
        },
      },
    },
  });

  const home = await getHomeOverview(user, "Asia/Kolkata", now);
  assert.deepEqual(
    [home.week.total, home.week.failed, home.week.averageMs],
    [2, 1, 2000],
  );
  assert.deepEqual(home.progress, {
    hasWorkflow: true,
    hasRun: true,
    hasCredential: false,
  });
  assert.deepEqual(
    home.attention.items.map(({ id, kind }) => [id, kind]),
    [
      [rates.id, "failed"],
      [daily.id, "setup"],
    ],
  );
  assert.deepEqual(
    home.upcoming.map(({ workflowId }) => workflowId),
    [daily.id],
  );
  assert.deepEqual(
    home.boards.map(({ id, run }) => [id, run?.status]),
    [
      [daily.id, undefined],
      [rates.id, "FAILED"],
    ],
  );
  assert.equal(home.shownBoardId, rates.id);
  assert.equal(home.boards[1].edges.length, 2);

  const shell = await getShell(user.id);
  assert.equal(shell.workflowCount, 2);
  assert.equal(shell.activeScheduleCount, 1);
  assert.deepEqual(
    shell.recent.map(({ id, status }) => [id, status]),
    [
      [daily.id, null],
      [rates.id, "FAILED"],
    ],
  );
});

test("the week starts at midnight where the person is", options, async () => {
  const { getHomeOverview } = await load();
  const user = await createUser();
  const workflow = await addWorkflow(user, "exchange-rates");
  const now = Date.parse("2026-12-23T19:00:00Z");
  await addRun(workflow.id, "SUCCESS", new Date("2026-12-17T18:29:00Z"));
  await addRun(workflow.id, "SUCCESS", new Date("2026-12-17T18:31:00Z"));

  const { week } = await getHomeOverview(user, "Asia/Kolkata", now);
  assert.equal(week.total, 1);
  assert.equal(week.days[0].succeeded, 1);
});

test("a new account starts empty without errors", options, async () => {
  const { getHomeOverview, getShell } = await load();
  const user = await createUser();
  const home = await getHomeOverview(user, "UTC");
  assert.equal(home.progress.hasWorkflow, false);
  assert.equal(home.week.successRate, null);
  assert.deepEqual(home.attention, { items: [], moreCount: 0 });
  assert.deepEqual((await getShell(user.id)).recent, []);
});

test("devices are private and never expose a token", options, async () => {
  const { prisma, listDevices, findSessionToken } = await load();
  const [user, stranger] = [await createUser(), await createUser()];
  const session = await prisma.session.create({
    data: {
      id: `hub-${randomUUID()}`,
      token: randomUUID(),
      userId: user.id,
      expiresAt: new Date(Date.now() + 60_000),
    },
  });
  const devices = await listDevices(user.id, session.id);
  assert.equal(devices.length, 1);
  assert.equal(devices[0].isCurrent, true);
  assert.ok(!JSON.stringify(devices).includes(session.token));
  assert.equal(await findSessionToken(user.id, session.id), session.token);
  await assert.rejects(findSessionToken(stranger.id, session.id));
  assert.deepEqual(await listDevices(stranger.id, session.id), []);
});

test("preferences stay out of ordinary user reads", options, async () => {
  const { prisma, getSavedPreferences } = await load();
  const user = await createUser();
  await prisma.user.update({
    where: { id: user.id },
    data: { preferences: { timeZone: "Asia/Kolkata" } },
  });
  const read = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.ok(!("preferences" in read));
  assert.deepEqual(await getSavedPreferences(user.id), {
    timeZone: "Asia/Kolkata",
  });
});

test(
  "one file holds every workflow and can be read back",
  options,
  async () => {
    const { exportAllWorkflows, readWorkflowFile } = await load();
    const user = await createUser();
    await assert.rejects(exportAllWorkflows(user.id), /nothing to download/);
    await addWorkflow(user, "exchange-rates");
    await addWorkflow(user, "form-sorting");

    const parts = splitWorkflowBundle(
      JSON.stringify(await exportAllWorkflows(user.id)),
    );
    assert.equal(parts?.length, 2);
    for (const { name, text } of parts ?? []) {
      assert.equal(readWorkflowFile(text).name, name);
    }
    assert.equal(splitWorkflowBundle(parts?.[0].text ?? ""), null);
    assert.equal(splitWorkflowBundle("{"), null);
  },
);

test("deleting a user removes everything they had", options, async () => {
  const { prisma } = await load();
  const user = await createUser();
  const workflow = await addWorkflow(user, "exchange-rates");
  await addRun(workflow.id, "SUCCESS", new Date());
  await prisma.user.delete({ where: { id: user.id } });
  assert.equal(
    (await prisma.workflow.count({ where: { userId: user.id } })) +
      (await prisma.execution.count({ where: { workflowId: workflow.id } })) +
      (await prisma.node.count({ where: { workflowId: workflow.id } })),
    0,
  );
});
