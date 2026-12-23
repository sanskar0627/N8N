import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, mock } from "node:test";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) {
  process.env.DATABASE_URL = url;
  process.env.ENCRYPTION_KEY ??= "test-encryption-key-1234";
}

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/features/credentials/server/overview")),
  ...(await import("../src/features/credentials/server/routers")),
  ...(await import("../src/trpc/init")),
});

const createOwner = async () => {
  const { prisma } = await load();
  const id = `test-${randomUUID()}`;
  await prisma.user.create({
    data: { id, name: "Test", email: `${id}@test.dev` },
  });
  return id;
};

const callerFor = async (userId: string) => {
  const { createCallerFactory, credentialsRouter } = await load();
  return createCallerFactory(credentialsRouter)({
    getSession: async () => ({ user: { id: userId } }),
  } as never);
};

const addCredential = async (userId: string, name: string) => {
  const { prisma } = await load();
  return prisma.credential.create({
    data: { userId, name, type: "GEMINI", value: "AIzaSecretKey" },
  });
};

const addWorkflow = async (userId: string, credentialIds: string[]) => {
  const { prisma } = await load();
  await prisma.workflow.create({
    data: {
      userId,
      name: "Test",
      nodes: {
        create: credentialIds.map((credentialId) => ({
          name: "Gemini",
          type: "GEMINI" as const,
          position: {},
          data: { credentialId },
        })),
      },
    },
  });
};

after(async () => {
  if (!url) return;
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: "test-" } } });
  await prisma.$disconnect();
});

test("counts each workflow once and only the owner's", options, async () => {
  const { getCredentialOverview } = await load();
  const [owner, stranger] = [await createOwner(), await createOwner()];
  const used = await addCredential(owner, "Used");
  const unused = await addCredential(owner, "Unused");
  await addWorkflow(owner, [used.id, used.id]);
  await addWorkflow(owner, [used.id, ""]);
  await addWorkflow(stranger, [used.id, unused.id]);

  const { credentials, hasMore } = await getCredentialOverview(owner);
  const counts = Object.fromEntries(
    credentials.map(({ name, workflowCount }) => [name, workflowCount]),
  );

  assert.deepEqual(counts, { Used: 2, Unused: 0 });
  assert.equal(hasMore, false);
  assert.ok(credentials.every((credential) => !("value" in credential)));
  assert.equal((await getCredentialOverview(stranger)).credentials.length, 0);
});

test("tests a key for its owner only, up to a limit", options, async () => {
  const request = mock.method(globalThis, "fetch", async () =>
    Response.json({}),
  );
  const [owner, stranger] = [await createOwner(), await createOwner()];
  const { id } = await addCredential(owner, "Key");
  const asOwner = await callerFor(owner);
  const asStranger = await callerFor(stranger);

  await assert.rejects(asStranger.testConnection({ id }), {
    code: "NOT_FOUND",
  });
  assert.equal(request.mock.callCount(), 0);

  for (let attempt = 0; attempt < 20; attempt++) {
    const check = await asOwner.testConnection({ id });
    assert.equal(check.status, "valid");
  }
  await assert.rejects(asOwner.testConnection({ id }), {
    code: "TOO_MANY_REQUESTS",
  });
  mock.restoreAll();
});
