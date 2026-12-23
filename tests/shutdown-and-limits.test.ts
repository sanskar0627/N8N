import assert from "node:assert/strict";
import test from "node:test";
import { getExecutor } from "../src/features/executions/lib/executor-registry";
import {
  connectWhileVisible,
  type RunStream,
} from "../src/features/executions/lib/run-stream";
import { openStatusStreams } from "../src/features/executions/lib/status-bus";
import { findGraphProblem } from "../src/features/workflows/server/graph";
import type { NodeType } from "../src/generated/prisma/enums";
import { limitWithoutVisitorIp } from "../src/lib/auth";

const signIn = (headers: Record<string, string> = {}) =>
  new Request("https://m9m.example/api/auth/sign-in/email", { headers });
const perVisitor = { window: 10, max: 3 };

test("visitors without a known address do not lock each other out", () => {
  const environment = process.env as Record<string, string | undefined>;
  const previous = environment.NODE_ENV;
  environment.NODE_ENV = "production";
  try {
    assert.equal(
      limitWithoutVisitorIp(
        signIn({ "x-forwarded-for": "8.8.8.8, 172.18.0.1" }),
        perVisitor,
      ),
      perVisitor,
    );
    for (const headers of [{}, { "x-forwarded-for": "172.18.0.1" }]) {
      const limit = limitWithoutVisitorIp(
        signIn(headers as Record<string, string>),
        perVisitor,
      );
      assert.ok(limit && limit.max >= 100);
    }
    assert.equal(
      limitWithoutVisitorIp(
        new Request("https://m9m.example/api/auth/get-session"),
        { window: 10, max: 100 },
      ),
      false,
    );
  } finally {
    environment.NODE_ENV = previous;
  }
});

test("live status connections close when the server is asked to stop", () => {
  let closed = 0;
  openStatusStreams.add(() => closed++);
  process.emit("SIGTERM", "SIGTERM");
  assert.equal(closed, 1);
  openStatusStreams.clear();
});

test("a hidden tab gives its connection back", () => {
  let open = 0;
  const stream = {
    connect: () => {
      open++;
      return () => {
        open--;
      };
    },
    wake: () => {},
  } as Pick<RunStream, "connect" | "wake">;
  let notify = () => {};
  const page = {
    visibilityState: "hidden" as DocumentVisibilityState,
    addEventListener: (_type: string, listener: () => void) => {
      notify = listener;
    },
    removeEventListener: () => {},
  };

  const stop = connectWhileVisible(stream, page as unknown as Document);
  assert.equal(open, 0);
  page.visibilityState = "visible";
  notify();
  notify();
  assert.equal(open, 1);
  page.visibilityState = "hidden";
  notify();
  assert.equal(open, 0);
  page.visibilityState = "visible";
  notify();
  stop();
  assert.equal(open, 0);
});

test("only real step types have an executor", () => {
  for (const type of ["constructor", "toString", "__proto__", "NOPE"]) {
    assert.throws(() => getExecutor(type as NodeType), /No executor found/);
  }
});

test("says which name has to be changed", () => {
  const problem = findGraphProblem([
    {
      id: "a",
      type: "HTTP_REQUEST",
      position: { x: 0, y: 0 },
      data: { variableName: "my-var" },
    },
  ]);
  assert.match(problem ?? "", /^Rename "my-var"/);
});
