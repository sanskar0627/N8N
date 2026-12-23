import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) process.env.DATABASE_URL = url;

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/features/workflows/server/save-graph")),
});

const createOwner = async () => {
  const { prisma } = await load();
  const id = `test-${randomUUID()}`;
  await prisma.user.create({
    data: { id, name: "Test", email: `${id}@test.dev` },
  });
  const workflow = await prisma.workflow.create({
    data: { name: "Test", userId: id },
  });
  return { userId: id, workflowId: workflow.id };
};

const trigger = (id: string, x = 0) => ({
  id,
  type: "MANUAL_TRIGGER",
  position: { x, y: 0 },
  data: {},
});

after(async () => {
  if (!url) return;
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: "test-" } } });
  await prisma.$disconnect();
});

test("saves, updates and removes nodes in place", options, async () => {
  const { prisma, saveWorkflowGraph } = await load();
  const owner = await createOwner();
  const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];

  await saveWorkflowGraph({
    ...owner,
    nodes: [trigger(a), trigger(b)],
    edges: [{ source: a, target: b }],
  });
  await saveWorkflowGraph({
    ...owner,
    nodes: [trigger(a, 50), trigger(c)],
    edges: [{ source: a, target: c }],
  });

  const saved = await prisma.workflow.findUniqueOrThrow({
    where: { id: owner.workflowId },
    include: { nodes: true, connection: true },
  });
  assert.deepEqual(saved.nodes.map((n) => n.id).sort(), [a, c].sort());
  assert.deepEqual(saved.nodes.find((n) => n.id === a)?.position, {
    x: 50,
    y: 0,
  });
  assert.equal(saved.connection.length, 1);
  assert.equal(saved.connection[0].toNodeId, c);
});

test("keeps users out of each other's workflows", options, async () => {
  const { prisma, saveWorkflowGraph } = await load();
  const alice = await createOwner();
  const bob = await createOwner();
  const aliceNode = randomUUID();
  const credential = await prisma.credential.create({
    data: { name: "k", type: "GEMINI", value: "x", userId: alice.userId },
  });
  await saveWorkflowGraph({ ...alice, nodes: [trigger(aliceNode)], edges: [] });

  await assert.rejects(
    saveWorkflowGraph({
      workflowId: alice.workflowId,
      userId: bob.userId,
      nodes: [trigger(randomUUID())],
      edges: [],
    }),
    { code: "NOT_FOUND" },
  );
  await assert.rejects(
    saveWorkflowGraph({ ...bob, nodes: [trigger(aliceNode)], edges: [] }),
    { code: "CONFLICT" },
  );
  await assert.rejects(
    saveWorkflowGraph({
      ...bob,
      nodes: [
        {
          id: randomUUID(),
          type: "GEMINI",
          position: { x: 0, y: 0 },
          data: { credentialId: credential.id },
        },
      ],
      edges: [],
    }),
    { code: "BAD_REQUEST" },
  );

  const own = randomUUID();
  await saveWorkflowGraph({
    ...bob,
    nodes: [trigger(own)],
    edges: [{ source: own, target: aliceNode }],
  });
  assert.equal(
    await prisma.connection.count({ where: { workflowId: bob.workflowId } }),
    0,
  );
});
