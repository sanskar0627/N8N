import assert from "node:assert/strict";
import test from "node:test";
import { describeSignIn } from "../src/features/account/server/sign-in-alert";

const now = Date.parse("2026-12-23T12:00:00Z");

test("a sign-in names the account", () => {
  const user = {
    email: "ada@example.com",
    createdAt: new Date(now - 86_400_000),
  };
  assert.deepEqual(describeSignIn(user, now), {
    title: "Sign-in: ada@example.com",
    event: "sign-in",
  });
});

test("the first sign-in is announced as a new account", () => {
  const user = { email: "ada@example.com", createdAt: new Date(now - 2_000) };
  assert.deepEqual(describeSignIn(user, now), {
    title: "New account: ada@example.com",
    event: "sign-up",
  });
});
