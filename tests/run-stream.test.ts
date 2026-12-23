import assert from "node:assert/strict";
import test from "node:test";
import {
  applyRunEvent,
  initialRunState,
  parseRunEvent,
  type RunEvent,
} from "../src/features/executions/lib/run-state";
import { RunStream } from "../src/features/executions/lib/run-stream";

const run = (
  executionId: string,
  status: "RUNNING" | "SUCCESS" | "FAILED",
): RunEvent => ({ type: "execution", executionId, status });
const step = (
  executionId: string,
  nodeId: string,
  status: "loading" | "success" | "error",
): RunEvent => ({ type: "node", executionId, nodeId, status });
const play = (events: RunEvent[]) =>
  events.reduce(applyRunEvent, initialRunState);

test("reads only well-formed events", () => {
  assert.deepEqual(parseRunEvent(JSON.stringify(run("e", "SUCCESS"))), {
    ...run("e", "SUCCESS"),
    error: undefined,
  });
  for (const raw of [
    "nope",
    "null",
    '{"type":"node","executionId":"e","status":"loading"}',
    '{"type":"execution","executionId":"e","status":"DONE"}',
    '{"type":"execution","status":"SUCCESS"}',
  ]) {
    assert.equal(parseRunEvent(raw), null, raw);
  }
});

test("a replay after reconnecting never moves a run back", () => {
  const events = [
    run("e", "RUNNING"),
    step("e", "a", "loading"),
    step("e", "a", "success"),
    step("e", "b", "loading"),
  ];
  const before = play(events);
  assert.deepEqual(events.reduce(applyRunEvent, before), before);

  const finished = play([...events, run("e", "FAILED")]);
  assert.equal(finished.status, "FAILED");
  assert.deepEqual(finished.nodes, {
    a: { status: "success", error: undefined },
  });
  assert.deepEqual(events.reduce(applyRunEvent, finished), finished);
});

test("a newer run replaces the old one and ignores its late events", () => {
  const state = play([
    step("one", "a", "success"),
    run("two", "RUNNING"),
    step("one", "b", "error"),
    run("one", "FAILED"),
  ]);
  assert.equal(state.executionId, "two");
  assert.equal(state.status, "RUNNING");
  assert.deepEqual(state.nodes, {});
});

test("shares one connection, and retries an error response with a limit", () => {
  const sources: Array<{
    readyState: number;
    closed: boolean;
    close: () => void;
    onopen: null | (() => void);
    onmessage: null | ((message: { data: string }) => void);
    onerror: null | (() => void);
  }> = [];
  const retries: Array<() => void> = [];
  const stream = new RunStream("w/1", {
    createSource: (url) => {
      assert.equal(url, "/api/workflows/w%2F1/status");
      const source = {
        readyState: 1,
        closed: false,
        close() {
          this.closed = true;
        },
        onopen: null,
        onmessage: null,
        onerror: null,
      };
      sources.push(source);
      return source as never;
    },
    schedule: (callback) => {
      retries.push(callback);
      return () => {
        retries.splice(retries.indexOf(callback), 1);
      };
    },
  });

  const release = stream.connect();
  const releaseOther = stream.connect();
  assert.equal(sources.length, 1);

  let notified = 0;
  stream.subscribe(() => notified++);
  const message = { data: JSON.stringify(step("e", "a", "loading")) };
  sources[0].onmessage?.(message);
  sources[0].onmessage?.(message);
  assert.equal(notified, 1);
  assert.equal(stream.getState().nodes.a.status, "loading");

  sources[0].readyState = 0;
  sources[0].onerror?.();
  assert.equal(retries.length, 0);

  for (let attempt = 0; attempt < 6; attempt++) {
    const source = sources.at(-1);
    if (!source) break;
    source.readyState = 2;
    source.onerror?.();
    retries.shift()?.();
  }
  assert.equal(sources.length, 6);
  assert.equal(retries.length, 0);

  stream.wake();
  assert.equal(sources.length, 7);

  release();
  assert.equal(sources[6].closed, false);
  releaseOther();
  releaseOther();
  assert.equal(sources[6].closed, true);
  stream.wake();
  assert.equal(sources.length, 7);
});

test("skipped steps stay skipped and a condition keeps its answer", () => {
  const skipped = parseRunEvent(
    '{"type":"node","executionId":"e","nodeId":"b","status":"skipped"}',
  );
  const answered = parseRunEvent(
    '{"type":"node","executionId":"e","nodeId":"c","status":"success","branch":"no"}',
  );
  const odd = parseRunEvent(
    '{"type":"node","executionId":"e","nodeId":"c","status":"success","branch":"x"}',
  );
  assert.ok(skipped && answered && odd);
  assert.equal("branch" in odd, false);

  const state = play([
    run("e", "RUNNING"),
    answered,
    skipped,
    step("e", "b", "loading"),
    run("e", "SUCCESS"),
  ]);
  assert.equal(state.nodes.b.status, "skipped");
  assert.equal(state.nodes.c.branch, "no");
});
