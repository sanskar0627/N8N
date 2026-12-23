import assert from "node:assert/strict";
import test from "node:test";
import { describeSignIn } from "../src/features/account/server/sign-in-alert";

const now = Date.parse("2026-12-23T12:00:00Z");

test("a returning person is announced as a sign-in", () => {
  const user = { createdAt: new Date(now - 86_400_000) };
  assert.deepEqual(describeSignIn(user, now), {
    title: "Someone signed in to M9M",
    event: "sign-in",
  });
});

test("the first sign-in is announced as a new account", () => {
  const user = { createdAt: new Date(now - 2_000) };
  assert.deepEqual(describeSignIn(user, now), {
    title: "New account on M9M",
    event: "sign-up",
  });
});
