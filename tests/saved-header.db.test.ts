import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) process.env.DATABASE_URL = url;
process.env.ENCRYPTION_KEY ??= "test-encryption-key-0000000000";

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/lib/encryption")),
  ...(await import("../src/features/workflows/server/saved-header")),
  ...(await import("../src/features/workflows/server/save-graph")),
});

const createStep = async (type = "HTTP_REQUEST") => {
  const { prisma, saveWorkflowGraph } = await load();
  const userId = `test-${randomUUID()}`;
  await prisma.user.create({
    data: { id: userId, name: "Test", email: `${userId}@test.dev` },
  });
  const workflow = await prisma.workflow.create({
    data: { name: "Test", userId },
  });
  const nodeId = randomUUID();
  const save = (data: Record<string, unknown>) =>
    saveWorkflowGraph({
      userId,
      workflowId: workflow.id,
      nodes: [{ id: nodeId, type, position: { x: 0, y: 0 }, data }],
      edges: [],
    });
  await save({ variableName: "api" });
  const read = async () =>
    (await prisma.node.findUniqueOrThrow({ where: { id: nodeId } }))
      .data as Record<string, string>;
  return { step: { userId, workflowId: workflow.id, nodeId }, save, read };
};

after(async () => {
  if (!url) return;
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: "test-" } } });
  await prisma.$disconnect();
});

test(
  "a key is stored encrypted, kept on save and removed",
  options,
  async () => {
    const { decrypt, saveRequestHeader, removeRequestHeader } = await load();
    const { step, save, read } = await createStep();
    const header = { name: "X-Key", value: "my-secret-key" };

    assert.deepEqual(await saveRequestHeader(step, header), { name: "X-Key" });
    await save({ variableName: "renamed" });
    const saved = await read();
    assert.equal(saved.variableName, "renamed");
    assert.equal(saved.savedHeaderName, "X-Key");
    assert.match(saved.savedHeaderValue, /^enc:v1:/);
    assert.equal(decrypt(saved.savedHeaderValue), "my-secret-key");

    await removeRequestHeader(step);
    await save({ variableName: "renamed", savedHeaderName: "X-Key" });
    assert.deepEqual(await read(), { variableName: "renamed" });
  },
);

test(
  "only the owner can touch the key of a request step",
  options,
  async () => {
    const { saveRequestHeader, removeRequestHeader } = await load();
    const alice = await createStep();
    const bob = await createStep();
    const other = await createStep("SET_DATA");
    const header = { name: "X-Key", value: "my-secret-key" };
    await saveRequestHeader(alice.step, header);
    const before = await alice.read();

    const asBob = { ...alice.step, userId: bob.step.userId };
    await assert.rejects(saveRequestHeader(asBob, header), /not found/);
    await assert.rejects(removeRequestHeader(asBob), /not found/);
    const mixed = { ...bob.step, nodeId: alice.step.nodeId };
    await assert.rejects(saveRequestHeader(mixed, header), /Save the workflow/);
    await assert.rejects(saveRequestHeader(other.step, header), /Save the/);
    assert.deepEqual(await alice.read(), before);
  },
);

test(
  "saving a key and the canvas together loses neither",
  options,
  async () => {
    const { saveRequestHeader } = await load();
    const { step, save, read } = await createStep();
    for (let round = 0; round < 5; round++) {
      const value = `my-secret-key-${round}`;
      await Promise.all([
        save({ variableName: `name${round}` }),
        saveRequestHeader(step, { name: "X-Key", value }),
      ]);
      const { decrypt } = await load();
      const saved = await read();
      assert.equal(saved.variableName, `name${round}`);
      assert.equal(decrypt(saved.savedHeaderValue), value);
    }
  },
);
