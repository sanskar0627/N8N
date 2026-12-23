import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, afterEach } from "node:test";
import type { AiProviderId } from "../src/features/ai/providers";
import { findWorkflowTemplate } from "../src/features/workflows/templates";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) {
  process.env.DATABASE_URL = url;
  process.env.ENCRYPTION_KEY ??= "test-encryption-key-1234";
}

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/features/ai/server/router")),
  ...(await import("../src/features/workflows/server/create-workflow")),
  ...(await import("../src/features/workflows/server/save-graph")),
  ...(await import("../src/trpc/init")),
});

const createUser = async () => {
  const { prisma } = await load();
  const id = `ai-${randomUUID()}`;
  return prisma.user.create({
    data: { id, name: "Test", email: `${id}@test.dev` },
  });
};

const addKey = async (userId: string, type: AiProviderId) => {
  const { prisma } = await load();
  return prisma.credential.create({
    data: { userId, name: type, type, value: `${type}-private-key` },
  });
};

const callerFor = async (userId: string) => {
  const { createCallerFactory, aiRouter } = await load();
  return createCallerFactory(aiRouter)({
    getSession: async () => ({ user: { id: userId } }),
  } as never);
};

const originalFetch = globalThis.fetch;
const stubModels = (respond: () => Response) => {
  const keys: Array<string | null> = [];
  globalThis.fetch = async (_input, init) => {
    keys.push(new Headers(init?.headers).get("authorization"));
    return respond();
  };
  return keys;
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

after(async () => {
  if (!url) return;
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: "ai-" } } });
  await prisma.$disconnect();
});

test("lists models with the owner's key only, and once", options, async () => {
  const [owner, stranger] = [await createUser(), await createUser()];
  const { id } = await addKey(owner.id, "GROQ");
  const keys = stubModels(() =>
    Response.json({ data: [{ id: "llama-3.1-8b-instant", active: true }] }),
  );
  const input = { provider: "GROQ", credentialId: id } as const;

  const caller = await callerFor(owner.id);
  const list = await caller.listModels(input);
  assert.deepEqual(list, {
    models: [{ id: "llama-3.1-8b-instant", name: "Llama 3.1 8B Instant" }],
    problem: null,
  });
  await caller.listModels(input);
  assert.deepEqual(keys, ["Bearer GROQ-private-key"]);

  await assert.rejects((await callerFor(stranger.id)).listModels(input), {
    code: "NOT_FOUND",
  });
  await assert.rejects(
    caller.listModels({ provider: "OPENAI", credentialId: id }),
    { code: "NOT_FOUND" },
  );
  await assert.rejects(caller.listModels({ provider: "GROQ" }), {
    code: "NOT_FOUND",
  });
});

test("reports a refused key and stops asking too often", options, async () => {
  const owner = await createUser();
  const { id } = await addKey(owner.id, "XAI");
  const keys = stubModels(() => new Response("{}", { status: 401 }));
  const caller = await callerFor(owner.id);
  const problems: Array<string | null> = [];
  for (let count = 0; count < 25; count++) {
    const list = await caller.listModels({ provider: "XAI", credentialId: id });
    assert.deepEqual(list.models, []);
    problems.push(list.problem);
  }
  assert.equal(problems[0], "rejected");
  assert.equal(problems.at(-1), "busy");
  assert.ok(keys.length <= 21);
});

test(
  "saves and copies a step with the key of its service",
  options,
  async () => {
    const { prisma, createWorkflow, prepareCopy, saveWorkflowGraph } =
      await load();
    const user = await createUser();
    const router = await addKey(user.id, "OPENROUTER");
    const gemini = await addKey(user.id, "GEMINI");
    const { id: workflowId } = await prisma.workflow.create({
      data: { name: "Switch", userId: user.id },
    });
    const nodeId = randomUUID();
    const save = (data: Record<string, unknown>) =>
      saveWorkflowGraph({
        workflowId,
        userId: user.id,
        nodes: [{ id: nodeId, type: "GEMINI", position: { x: 0, y: 0 }, data }],
        edges: [],
      });

    await save({ provider: "OPENROUTER", credentialId: router.id });
    await assert.rejects(
      save({ provider: "OPENROUTER", credentialId: gemini.id }),
      /different service/,
    );
    await assert.rejects(
      save({ credentialId: router.id }),
      /different service/,
    );
    await assert.rejects(save({ provider: "GROQ" }), /choose another one/);

    const copy = await createWorkflow(user, prepareCopy(user.id, workflowId));
    const [node] = await prisma.node.findMany({
      where: { workflowId: copy.id },
    });
    assert.deepEqual(node.data, {
      provider: "OPENROUTER",
      credentialId: router.id,
    });
  },
);

test("templates pick the key of a new AI service", options, async () => {
  const { prisma, createWorkflow, prepareTemplate } = await load();
  const template = findWorkflowTemplate("free-ai-ideas");
  assert.ok(template);
  const user = await createUser();
  const router = await addKey(user.id, "OPENROUTER");
  const { id } = await createWorkflow(user, prepareTemplate(user.id, template));
  const node = await prisma.node.findFirst({
    where: { workflowId: id, type: "OPENROUTER" },
  });
  assert.equal((node?.data as Record<string, unknown>).credentialId, router.id);
});
