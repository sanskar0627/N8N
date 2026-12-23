import assert from "node:assert/strict";
import test from "node:test";
import { toUserErrorMessage } from "../src/features/executions/lib/execution-errors";
import { withTimeout } from "../src/features/executions/lib/run-node";
import {
  getLatestRunMessages,
  publishNodeStatus,
  publishRunFinished,
  publishRunStarted,
  type StatusMessage,
  subscribeToWorkflow,
} from "../src/features/executions/lib/status-bus";
import { toStoredOutput } from "../src/features/executions/lib/stored-output";
import { findDuplicateVariableNames } from "../src/features/executions/lib/variable-name";
import { WorkflowValidationError } from "../src/features/executions/lib/workflow-error";
import { buildExecutionPlan } from "../src/features/executions/lib/workflow-plan";
import { isInngestEndpointEnabled } from "../src/inngest/utils";

const node = (id: string, type = "HTTP_REQUEST") => ({ id, type });
const conn = (fromNodeId: string, toNodeId: string) => ({
  fromNodeId,
  toNodeId,
});
const ids = (nodes: { id: string }[]) => nodes.map((item) => item.id);

test("plans a diamond so both branches run before the join", () => {
  const plan = ids(
    buildExecutionPlan(
      [node("d"), node("b"), node("c"), node("a"), node("t", "MANUAL_TRIGGER")],
      [
        conn("t", "a"),
        conn("a", "b"),
        conn("a", "c"),
        conn("b", "d"),
        conn("c", "d"),
      ],
    ),
  );

  assert.deepEqual(plan.slice(0, 2), ["t", "a"]);
  assert.deepEqual(plan.slice(2, 4).sort(), ["b", "c"]);
  assert.equal(plan[4], "d");
});

test("leaves out nodes that are not connected to the trigger", () => {
  const nodes = [
    node("t", "MANUAL_TRIGGER"),
    node("a"),
    node("loose"),
    node("s", "STRIPE_TRIGGER"),
    node("b"),
  ];
  const connections = [conn("t", "a"), conn("s", "b")];

  assert.deepEqual(ids(buildExecutionPlan(nodes, connections)), ["t", "a"]);
  assert.deepEqual(ids(buildExecutionPlan(nodes, connections, "s")), [
    "s",
    "b",
  ]);
});

test("explains why a workflow cannot run", () => {
  const rejects = (message: RegExp, run: () => unknown) =>
    assert.throws(
      run,
      (error) =>
        error instanceof WorkflowValidationError && message.test(error.message),
    );

  rejects(/Add a trigger/, () => buildExecutionPlan([node("a")], []));
  rejects(/Add a trigger/, () =>
    buildExecutionPlan([node("i", "INITIAL")], []),
  );
  rejects(/receives an event/, () =>
    buildExecutionPlan(
      [node("s", "STRIPE_TRIGGER"), node("a")],
      [conn("s", "a")],
    ),
  );
  rejects(/Nothing is connected/, () =>
    buildExecutionPlan([node("t", "MANUAL_TRIGGER"), node("a")], []),
  );
  rejects(/contains a loop/, () =>
    buildExecutionPlan(
      [node("t", "MANUAL_TRIGGER"), node("a"), node("b")],
      [conn("t", "a"), conn("a", "b"), conn("b", "a")],
    ),
  );
  rejects(/no longer in the workflow/, () =>
    buildExecutionPlan([node("a")], [], "gone"),
  );
});

test("stops a step that ignores its abort signal", async () => {
  const controller = new AbortController();
  await assert.rejects(
    withTimeout(() => new Promise(() => {}), controller, 20),
    /took longer than/,
  );
  assert.equal(controller.signal.aborted, true);
  assert.equal(
    await withTimeout(async () => "done", new AbortController(), 20),
    "done",
  );
});

test("replays the latest run and streams live events", () => {
  publishRunStarted("wf-1", "old");
  publishRunFinished("wf-1", "old", "SUCCESS");
  publishRunStarted("wf-1", "new");
  publishNodeStatus("wf-1", {
    executionId: "new",
    nodeId: "a",
    status: "loading",
  });

  assert.deepEqual(getLatestRunMessages("wf-1"), [
    { type: "execution", executionId: "new", status: "RUNNING" },
    { type: "node", executionId: "new", nodeId: "a", status: "loading" },
  ]);

  const received: StatusMessage[] = [];
  const unsubscribe = subscribeToWorkflow("wf-1", (message) =>
    received.push(message),
  );
  publishNodeStatus("wf-1", {
    executionId: "new",
    nodeId: "a",
    status: "error",
    error: "boom",
  });
  publishRunFinished("wf-1", "new", "FAILED", "boom");
  publishRunFinished("wf-1", "new", "FAILED", "boom");
  unsubscribe();
  publishRunStarted("wf-1", "later");

  assert.deepEqual(received, [
    {
      type: "node",
      executionId: "new",
      nodeId: "a",
      status: "error",
      error: "boom",
    },
    { type: "execution", executionId: "new", status: "FAILED", error: "boom" },
  ]);
});

test("ignores repeated statuses but lets a re-run start over", () => {
  const received: string[] = [];
  const unsubscribe = subscribeToWorkflow("wf-2", (message) =>
    received.push(message.status),
  );
  const publish = (status: "loading" | "success") =>
    publishNodeStatus("wf-2", { executionId: "x", nodeId: "a", status });

  publishRunStarted("wf-2", "x");
  publish("loading");
  publish("success");
  publish("loading");
  publish("success");
  assert.deepEqual(received, ["RUNNING", "loading", "success"]);

  publishRunStarted("wf-2", "x");
  publish("loading");
  assert.deepEqual(received.slice(3), ["RUNNING", "loading"]);
  unsubscribe();
});

test("forgets old workflows and survives a broken listener", () => {
  subscribeToWorkflow("wf-3", () => {
    throw new Error("closed");
  });
  publishRunStarted("wf-3", "x");
  publishRunStarted("wf-old", "x");
  for (let index = 0; index < 600; index++) {
    publishRunStarted(`bulk-${index}`, "x");
  }
  assert.deepEqual(getLatestRunMessages("wf-old"), []);
  assert.equal(getLatestRunMessages("bulk-599").length, 1);
});

test("stores output that Postgres accepts and keeps it bounded", () => {
  const output = toStoredOutput(
    {
      a: { text: "nul\u0000 half \ud83d", password: "x" },
      big: "x".repeat(3_000_000),
      small: 1,
    },
    ["a: note"],
  );

  assert.deepEqual(output, {
    a: { text: "nul half \ufffd", password: "[redacted]" },
    big: "[2.9 MB of output not saved]",
    small: 1,
    _warnings: ["a: note"],
  });
});

test("keeps secrets and database internals out of error messages", () => {
  assert.equal(
    toUserErrorMessage(new Error("Bad key sk-ant-1234567890abc")),
    "Bad key [redacted]",
  );
  const databaseError = new Error('Invalid `prisma.node.findFirst()` in "db"');
  databaseError.name = "PrismaClientKnownRequestError";
  assert.match(toUserErrorMessage(databaseError), /on our side/);
  assert.match(
    toUserErrorMessage(new Error("timeout exceeded when trying to connect")),
    /on our side/,
  );
  assert.ok(toUserErrorMessage(new Error("x".repeat(5_000))).length < 1_100);
});

test("flags a variable that would overwrite its trigger's data", () => {
  const http = { type: "HTTP_REQUEST", data: { variableName: "stripe" } };
  assert.deepEqual(findDuplicateVariableNames([http]), []);
  assert.deepEqual(
    findDuplicateVariableNames([{ type: "STRIPE_TRIGGER", data: {} }, http]),
    ["stripe"],
  );
});

test("does not serve Inngest in production without a signing key", () => {
  const env = process.env as Record<string, string | undefined>;
  const saved = { ...env };
  try {
    env.INNGEST_DEV = "1";
    env.NODE_ENV = "production";
    delete env.INNGEST_SIGNING_KEY;
    assert.equal(isInngestEndpointEnabled(), false);
    env.INNGEST_SIGNING_KEY = "signkey-prod-abc";
    assert.equal(isInngestEndpointEnabled(), true);
  } finally {
    env.NODE_ENV = saved.NODE_ENV;
    env.INNGEST_DEV = saved.INNGEST_DEV;
    env.INNGEST_SIGNING_KEY = saved.INNGEST_SIGNING_KEY;
    for (const key of ["NODE_ENV", "INNGEST_DEV", "INNGEST_SIGNING_KEY"]) {
      if (saved[key] === undefined) delete env[key];
    }
  }
});
