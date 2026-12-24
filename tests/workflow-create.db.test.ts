import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import test, { after } from "node:test";
import { FREE_WORKFLOW_LIMIT } from "../src/config/constants";
import { toWorkflowFileText } from "../src/features/workflows/lib/workflow-file";
import { findWorkflowTemplate } from "../src/features/workflows/templates";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) process.env.DATABASE_URL = url;

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/features/workflows/server/create-workflow")),
  ...(await import("../src/features/workflows/server/list-workflows")),
  ...(await import("../src/features/workflows/server/workflow-file")),
});

const createUser = async () => {
  const { prisma } = await load();
  const id = `create-${randomUUID()}`;
  return prisma.user.create({
    data: { id, name: "Test", email: `${id}@test.dev` },
  });
};

const template = (id: string) => {
  const found = findWorkflowTemplate(id);
  assert.ok(found);
  return found;
};

after(async () => {
  if (!url) return;
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: "create-" } } });
  await prisma.$disconnect();
});

test(
  "templates are saved whole and pick the only credential",
  options,
  async () => {
    const { prisma, createWorkflow, prepareTemplate } = await load();
    const user = await createUser();
    const gemini = await prisma.credential.create({
      data: { name: "g", type: "GEMINI", value: "x", userId: user.id },
    });
    await prisma.credential.createMany({
      data: ["a", "b"].map((name) => ({
        name,
        type: "SLACK" as const,
        value: "x",
        userId: user.id,
      })),
    });

    const prepare = prepareTemplate(user.id, template("form-reply"));
    const first = await createWorkflow(user, prepare);
    const second = await createWorkflow(user, prepare);
    assert.equal(second.name, `${first.name} 2`);

    const nodes = await prisma.node.findMany({
      where: { workflowId: first.id },
    });
    const dataOf = (type: string) =>
      nodes.find((node) => node.type === type)?.data as Record<string, unknown>;
    assert.equal(nodes.length, 3);
    assert.equal(dataOf("GEMINI").credentialId, gemini.id);
    assert.equal(dataOf("SLACK").credentialId, undefined);
    assert.equal(
      await prisma.connection.count({ where: { workflowId: first.id } }),
      2,
    );
  },
);

test(
  "the free plan limit holds for templates and copies",
  options,
  async () => {
    const { prisma, createWorkflow, prepareTemplate, prepareCopy } =
      await load();
    const user = await createUser();
    const prepare = prepareTemplate(user.id, template("website-check"));
    const { id } = await createWorkflow(user, prepare);

    const results = await Promise.allSettled(
      Array.from({ length: FREE_WORKFLOW_LIMIT + 2 }, (_, index) =>
        createWorkflow(user, index % 2 ? prepare : prepareCopy(user.id, id)),
      ),
    );
    assert.equal(
      await prisma.workflow.count({ where: { userId: user.id } }),
      FREE_WORKFLOW_LIMIT,
    );
    assert.equal(
      results.filter(({ status }) => status === "fulfilled").length,
      FREE_WORKFLOW_LIMIT - 1,
    );
  },
);

test("a copy keeps the steps but none of the secrets", options, async () => {
  const { prisma, createWorkflow, prepareCopy } = await load();
  const user = await createUser();
  const stranger = await createUser();
  const credential = await prisma.credential.create({
    data: { name: "g", type: "GEMINI", value: "x", userId: user.id },
  });
  const [form, ai, slack] = [randomUUID(), randomUUID(), randomUUID()];
  const position = { x: 0, y: 0 };
  const original = await prisma.workflow.create({
    data: {
      name: "Orders",
      userId: user.id,
      nodes: {
        create: [
          {
            id: form,
            type: "GOOGLE_FORM_TRIGGER",
            name: "f",
            position,
            data: { secret: "form-secret" },
          },
          {
            id: ai,
            type: "GEMINI",
            name: "g",
            position,
            data: {
              variableName: "a",
              userPrompt: "Hi",
              credentialId: credential.id,
              apiKey: "inline-key",
            },
          },
          {
            id: slack,
            type: "SLACK",
            name: "s",
            position,
            data: {
              variableName: "b",
              content: "{{a.geminiResponse}}",
              credentialId: "deleted-credential",
              webhookUrl: "inline-url",
            },
          },
        ],
      },
    },
  });
  await prisma.connection.createMany({
    data: [
      { workflowId: original.id, fromNodeId: form, toNodeId: ai },
      { workflowId: original.id, fromNodeId: ai, toNodeId: slack },
    ],
  });

  await assert.rejects(
    createWorkflow(stranger, prepareCopy(stranger.id, original.id)),
    { code: "NOT_FOUND" },
  );
  assert.equal(
    await prisma.workflow.count({ where: { userId: stranger.id } }),
    0,
  );

  const copy = await createWorkflow(user, prepareCopy(user.id, original.id));
  const saved = await prisma.workflow.findUniqueOrThrow({
    where: { id: copy.id },
    include: { nodes: true, connection: true },
  });
  assert.equal(saved.name, "Orders copy");
  assert.equal(saved.connection.length, 2);
  assert.ok(saved.nodes.every(({ id }) => ![form, ai, slack].includes(id)));
  assert.doesNotMatch(
    JSON.stringify(saved.nodes),
    /form-secret|inline-key|inline-url|deleted-credential/,
  );
  assert.match(JSON.stringify(saved.nodes), new RegExp(credential.id));
});

test(
  "showcase files are saved whole and download unchanged",
  options,
  async () => {
    const { prisma, createWorkflow, prepareImport, exportWorkflow } =
      await load();
    const stranger = await createUser();

    for (const file of readdirSync("showcase")) {
      if (!file.endsWith(".m9m.json")) continue;
      const user = await createUser();
      const gemini = await prisma.credential.create({
        data: { name: "g", type: "GEMINI", value: "x", userId: user.id },
      });
      const text = readFileSync(`showcase/${file}`, "utf8");
      const { id } = await createWorkflow(user, prepareImport(user.id, text));

      const nodes = await prisma.node.findMany({ where: { workflowId: id } });
      for (const { type, data } of nodes) {
        const { credentialId, schedule } = data as {
          credentialId?: string;
          schedule?: { active: boolean };
        };
        assert.equal(credentialId, type === "GEMINI" ? gemini.id : undefined);
        assert.notEqual(schedule?.active, true);
      }
      const downloaded = await exportWorkflow(user.id, id);
      assert.equal(toWorkflowFileText(downloaded), text);
      await assert.rejects(exportWorkflow(stranger.id, id), {
        code: "NOT_FOUND",
      });
    }
  },
);

test("the free plan limit holds for files", options, async () => {
  const { prisma, createWorkflow, prepareImport } = await load();
  const user = await createUser();
  const text = readFileSync("showcase/ai-council.m9m.json", "utf8");
  const results = await Promise.allSettled(
    Array.from({ length: FREE_WORKFLOW_LIMIT + 2 }, () =>
      createWorkflow(user, prepareImport(user.id, text)),
    ),
  );
  const refused = results.filter(({ status }) => status === "rejected");
  assert.equal(refused.length, 2);
  for (const result of refused) {
    assert.equal((result as PromiseRejectedResult).reason.code, "FORBIDDEN");
  }
  assert.equal(
    await prisma.workflow.count({ where: { userId: user.id } }),
    FREE_WORKFLOW_LIMIT,
  );
});

test("the list shows steps in order and the latest run", options, async () => {
  const { prisma, createWorkflow, prepareTemplate, listWorkflows } =
    await load();
  const user = await createUser();
  const ran = await createWorkflow(
    user,
    prepareTemplate(user.id, template("news-summary")),
  );
  const idle = await createWorkflow(
    user,
    prepareTemplate(user.id, template("website-check")),
  );
  const startedAt = new Date("2026-05-01T10:00:00.000Z");
  await prisma.execution.createMany({
    data: [
      { status: "SUCCESS" as const, startedAt: new Date("2026-04-01") },
      { status: "FAILED" as const, startedAt },
    ].map((run) => ({
      ...run,
      workflowId: ran.id,
      inngestEventId: randomUUID(),
    })),
  });

  const [second, first] = await listWorkflows({
    userId: user.id,
    search: "",
    skip: 0,
    take: 10,
  });
  assert.deepEqual(first.stepTypes, [
    "MANUAL_TRIGGER",
    "HTTP_REQUEST",
    "GEMINI",
  ]);
  assert.equal(first.lastRun?.status, "FAILED");
  assert.equal(first.lastRun?.startedAt.getTime(), startedAt.getTime());
  assert.equal(second.lastRun, null);
  assert.deepEqual([first.id, second.id], [ran.id, idle.id]);
});
