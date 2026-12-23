import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };
if (url) process.env.DATABASE_URL = url;

const statements: string[] = [];
const sendQuery = pg.Client.prototype.query;
pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
  const [query] = args as [string | { text: string }];
  statements.push(typeof query === "string" ? query : query.text);
  return Reflect.apply(sendQuery, this, args);
} as typeof sendQuery;

const count = async <T>(work: () => Promise<T>) => {
  statements.length = 0;
  const result = await work();
  return { result, queries: statements.length };
};

const load = async () => ({
  prisma: (await import("../src/lib/db")).default,
  ...(await import("../src/features/workflows/server/save-graph")),
  ...(await import("../src/features/workflows/server/list-workflows")),
  ...(await import("../src/features/executions/server/list-runs")),
  ...(await import("../src/lib/auth-adapter")),
});

const createUser = async () => {
  const { prisma } = await load();
  const id = `trips-${randomUUID()}`;
  return prisma.user.create({
    data: { id, name: "Ada", email: `${id}@test.dev`, preferences: { a: 1 } },
  });
};

const createWorkflow = async (userId: string, name = "Test") => {
  const { prisma } = await load();
  return prisma.workflow.create({ data: { name, userId } });
};

after(async () => {
  if (!url) return;
  const { prisma } = await load();
  await prisma.user.deleteMany({ where: { id: { startsWith: "trips-" } } });
  await prisma.$disconnect();
});

test("a session is read with its user in one query", options, async () => {
  const { prisma, authDatabase } = await load();
  const { prismaAdapter } = await import("better-auth/adapters/prisma");
  const { id: userId } = await createUser();
  const token = randomUUID();
  await prisma.session.create({
    data: {
      id: token,
      token,
      userId,
      userAgent: "test",
      expiresAt: new Date(Date.now() + 60_000),
    },
  });

  const query = {
    model: "session",
    where: [{ field: "token", value: token }],
    join: { user: true as const },
  };
  const settings = { emailAndPassword: { enabled: true } };
  const usual = prismaAdapter(prisma, { provider: "postgresql" })(settings);
  const expected = await usual.findOne(query);
  const { result, queries } = await count(() =>
    authDatabase(settings).findOne(query),
  );
  assert.equal(queries, 1);
  assert.ok(expected);
  assert.deepEqual(result, expected);
  assert.equal(
    await authDatabase(settings).findOne({
      ...query,
      where: [{ field: "token", value: "' OR 1=1 --" }],
    }),
    null,
  );
});

test("saving only writes what changed", options, async () => {
  const { prisma, saveWorkflowGraph } = await load();
  const { id: userId } = await createUser();
  const { id: workflowId } = await createWorkflow(userId);
  const ids = Array.from({ length: 100 }, () => randomUUID());
  const nodes = ids.map((id, index) => ({
    id,
    type: index === 0 ? "MANUAL_TRIGGER" : "SET_DATA",
    position: { x: index, y: 0.5 },
    data:
      index === 0
        ? {}
        : { variableName: `v${index}`, content: `${index}`, gone: undefined },
  }));
  const edges = ids
    .slice(1)
    .map((target, index) => ({ source: ids[index], target }));
  const save = (
    changedNodes: typeof nodes,
    changedEdges: typeof edges = edges,
  ) =>
    count(() =>
      saveWorkflowGraph({
        workflowId,
        userId,
        nodes: changedNodes,
        edges: changedEdges,
      }),
    );
  const read = () =>
    prisma.workflow.findUniqueOrThrow({
      where: { id: workflowId },
      include: {
        nodes: { orderBy: { id: "asc" } },
        connection: { orderBy: { id: "asc" } },
      },
    });

  assert.equal((await save(nodes)).queries, 6);
  const first = await read();
  assert.equal(first.nodes.length, 100);
  assert.equal(first.connection.length, 99);

  const unchanged = await save(nodes);
  assert.equal(unchanged.queries, 4);
  const second = await read();
  assert.deepEqual(second.nodes, first.nodes);
  assert.deepEqual(second.connection, first.connection);
  assert.ok(second.updatedAt > first.updatedAt);

  const { graph } = unchanged.result;
  assert.deepEqual(
    graph.nodes.map(({ id }) => id),
    ids,
  );
  assert.equal(graph.connections.length, 99);

  const edited = nodes.map((node, index) =>
    index === 5
      ? { ...node, data: { variableName: "v5", content: "new" } }
      : node,
  );
  assert.equal((await save(edited)).queries, 5);
  const third = await read();
  assert.deepEqual(third.nodes.find(({ id }) => id === ids[5])?.data, {
    variableName: "v5",
    content: "new",
  });
  assert.deepEqual(third.connection, first.connection);

  await save(edited.slice(0, 50), edges.slice(0, 49));
  const fourth = await read();
  assert.equal(fourth.nodes.length, 50);
  assert.equal(fourth.connection.length, 49);
  await save(edited.slice(0, 50), [{ source: ids[0], target: ids[2] }]);
  assert.deepEqual(
    (await read()).connection.map((link) => [link.fromNodeId, link.toNodeId]),
    [[ids[0], ids[2]]],
  );
});

test("simultaneous saves of one workflow never mix", options, async () => {
  const { prisma, saveWorkflowGraph } = await load();
  const { id: userId } = await createUser();
  const { id: workflowId } = await createWorkflow(userId);
  const trigger = randomUUID();
  const versions = Array.from({ length: 6 }, () => [trigger, randomUUID()]);
  await Promise.all(
    versions.map(([first, second]) =>
      saveWorkflowGraph({
        workflowId,
        userId,
        nodes: [first, second].map((id) => ({
          id,
          type: "MANUAL_TRIGGER",
          position: { x: 0, y: 0 },
          data: {},
        })),
        edges: [{ source: first, target: second }],
      }),
    ),
  );
  const saved = await prisma.workflow.findUniqueOrThrow({
    where: { id: workflowId },
    include: { nodes: true, connection: true },
  });
  assert.equal(saved.nodes.length, 2);
  assert.equal(saved.connection.length, 1);
  assert.equal(
    saved.connection[0].toNodeId,
    saved.nodes.find(({ id }) => id !== trigger)?.id,
  );
});

test("lists are filtered, sorted and kept private", options, async () => {
  const { prisma, listRuns, listWorkflows } = await load();
  const [ada, bob] = [await createUser(), await createUser()];
  const first = await createWorkflow(ada.id, "Daily 100% report");
  const second = await createWorkflow(ada.id, "Other_name");
  const foreign = await createWorkflow(bob.id, "Daily");
  const startedAt = Date.now() - 100_000;
  const addRuns = (workflowId: string, total: number, offset: number) =>
    prisma.execution.createMany({
      data: Array.from({ length: total }, (_, index) => ({
        id: `${workflowId}-${String(index).padStart(2, "0")}`,
        workflowId,
        inngestEventId: randomUUID(),
        status: index % 3 === 0 ? ("FAILED" as const) : ("SUCCESS" as const),
        startedAt: new Date(startedAt + (index >> 1) * 1_000 + offset),
        output: { big: "x" },
      })),
    });
  await addRuns(first.id, 12, 0);
  await addRuns(second.id, 9, 1);
  await addRuns(foreign.id, 5, 2);
  await prisma.node.createMany({
    data: [
      { x: 300, type: "SLACK" as const },
      { x: 0, type: "MANUAL_TRIGGER" as const },
      { x: 20, type: "SET_DATA" as const },
    ].map(({ x, type }) => ({
      workflowId: first.id,
      name: type,
      type,
      position: { x, y: 0 },
    })),
  });

  const filter = { userId: ada.id, search: "", page: 1, pageSize: 100 };
  const expected = await prisma.execution.findMany({
    where: { workflow: { userId: ada.id } },
    omit: { output: true, inngestEventId: true, errorStack: true },
    include: { workflow: { select: { id: true, name: true } } },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
  });
  const { result: all, queries } = await count(() => listRuns(filter));
  assert.equal(queries, 2);
  assert.deepEqual(all, { items: expected, totalCount: 21 });

  const pages = await Promise.all(
    [1, 2, 3, 4, 5].map((page) => listRuns({ ...filter, page, pageSize: 5 })),
  );
  assert.deepEqual(
    pages.flatMap(({ items }) => items),
    expected,
  );

  const failed = await listRuns({ ...filter, status: "FAILED" });
  assert.deepEqual(
    failed.items,
    expected.filter(({ status }) => status === "FAILED"),
  );
  assert.equal(failed.totalCount, 7);
  assert.equal(
    (await listRuns({ ...filter, search: "100% R" })).items.length,
    12,
  );
  assert.equal((await listRuns({ ...filter, search: "%" })).totalCount, 12);
  assert.deepEqual(await listRuns({ ...filter, workflowId: foreign.id }), {
    items: [],
    totalCount: 0,
  });

  const page = { userId: ada.id, search: "", skip: 0, take: 10 };
  const listed = await count(() => listWorkflows(page));
  assert.equal(listed.queries, 1);
  const found = listed.result.find(({ id }) => id === first.id);
  assert.deepEqual(found?.stepTypes, ["MANUAL_TRIGGER", "SET_DATA", "SLACK"]);
  assert.equal(
    found?.lastRun?.startedAt.getTime(),
    expected
      .find(({ workflowId }) => workflowId === first.id)
      ?.startedAt.getTime(),
  );
  assert.ok(found?.updatedAt instanceof Date);
  assert.equal(listed.result.length, 2);
  assert.deepEqual(
    (await listWorkflows({ ...page, search: "r_n" })).map(({ id }) => id),
    [second.id],
  );
});
