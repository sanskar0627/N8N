import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) process.env.DATABASE_URL = url;
process.env.ENCRYPTION_KEY ??= "a-test-encryption-key";
process.env.BETTER_AUTH_SECRET ??= "a-test-secret";
process.env.OWNER_EMAILS = "trial-owner@test.dev";
delete process.env.POLAR_ACCESS_TOKEN;

const DAY = 24 * 60 * 60_000;

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/lib/polar-customer")),
  ...(await import("../src/lib/pro-trial")),
  ...(await import("../src/features/home/server/overview")),
  ...(await import("../src/features/subscriptions/server/routers")),
  ...(await import("../src/features/workflows/server/create-workflow")),
  ...(await import("../src/features/workflows/templates")),
  ...(await import("../src/trpc/init")),
});

const createUser = async (email = `${randomUUID()}@test.dev`) => {
  const { prisma } = await load();
  return prisma.user.create({
    data: {
      id: `trial-${randomUUID()}`,
      name: "Test",
      email,
      emailVerified: true,
    },
  });
};

const callBilling = async (user: { id: string }) => {
  const { billingRouter, createCallerFactory } = await load();
  return createCallerFactory(billingRouter)({
    getSession: async () => ({ user, session: {} }) as never,
  });
};

const setEnd = async (id: string, proTrialEndsAt: Date) =>
  (await load()).prisma.user.update({
    where: { id },
    data: { proTrialEndsAt },
  });

after(async () => {
  if (!url) return;
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: "trial-" } } });
  await prisma.$disconnect();
});

test("one click gives thirty days of Pro", options, async () => {
  const {
    hasActivePlan,
    createWorkflow,
    prepareTemplate,
    findWorkflowTemplate,
    getHomeOverview,
  } = await load();
  const user = await createUser();
  const template = findWorkflowTemplate("website-check");
  assert.ok(template);
  const add = () => createWorkflow(user, prepareTemplate(user.id, template));
  for (let count = 0; count < 3; count++) await add();
  await assert.rejects(add, { code: "FORBIDDEN" });
  assert.equal(await hasActivePlan(user), "inactive");
  assert.equal(
    await hasActivePlan({
      ...user,
      email: "trial-owner@test.dev",
      emailVerified: false,
    }),
    "inactive",
  );
  assert.equal((await getHomeOverview(user, "UTC")).canTryPro, true);

  const billing = await callBilling(user);
  const { endsAt } = await billing.startTrial();
  const days = (endsAt.getTime() - Date.now()) / DAY;
  assert.ok(days > 29.9 && days <= 30);

  assert.equal(await hasActivePlan(user), "active");
  await add();
  assert.equal((await getHomeOverview(user, "UTC")).canTryPro, false);
  assert.deepEqual(await billing.customerState(), {
    activeSubscriptions: [],
    isOwner: false,
    trialEndsAt: endsAt,
  });
});

test("clicking twice never adds more days", options, async () => {
  const user = await createUser();
  const billing = await callBilling(user);
  const ends = await Promise.all([
    billing.startTrial(),
    billing.startTrial(),
    billing.startTrial(),
  ]);
  assert.equal(new Set(ends.map(({ endsAt }) => endsAt.getTime())).size, 1);
});

test("the free month ends and cannot be taken again", options, async () => {
  const { hasActivePlan } = await load();
  const user = await createUser();
  await setEnd(user.id, new Date(Date.now() - 1_000));
  assert.equal(await hasActivePlan(user), "inactive");
  const billing = await callBilling(user);
  await assert.rejects(() => billing.startTrial(), {
    code: "BAD_REQUEST",
    message: "This account has already used its free month of Pro.",
  });
  assert.equal(await hasActivePlan(user), "inactive");
});

test("an account that already has Pro is not offered it", options, async () => {
  const { getHomeOverview, prisma } = await load();
  await prisma.user.deleteMany({ where: { email: "trial-owner@test.dev" } });
  const owner = await createUser("trial-owner@test.dev");
  assert.equal((await getHomeOverview(owner, "UTC")).canTryPro, false);
  const billing = await callBilling(owner);
  await assert.rejects(() => billing.startTrial(), { code: "BAD_REQUEST" });
});
