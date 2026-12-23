import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_HELD_PER_USER,
  measureData,
  openRunData,
} from "../src/features/executions/lib/run-data";

test("many small values weigh more than their text", () => {
  const list = Array.from({ length: 100_000 }, () => ({}));
  assert.ok(measureData(list) > 5 * JSON.stringify(list).length);
  assert.ok(measureData("a".repeat(1_000_000)) < 1_001_000);
});

test("the runs of one person share a limit and give it back", () => {
  const half = "a".repeat(MAX_HELD_PER_USER / 2 - 1_000);
  const first = openRunData("ann");
  const second = openRunData("ann");
  assert.equal(first.hold(half), true);
  assert.equal(second.hold(half), true);
  assert.equal(second.hold(half), false);
  assert.equal(openRunData("bob").hold(half), true);

  first.release();
  assert.equal(second.hold(half), true);
  second.release();
  assert.equal(openRunData("ann").hold(half), true);
});
