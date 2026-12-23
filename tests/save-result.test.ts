import assert from "node:assert/strict";
import { test } from "node:test";
import { TRPCClientError } from "@trpc/client";
import { toSaveFailure } from "../src/features/editor/lib/save-result";

const failWith = (httpStatus: number, message: string) =>
  TRPCClientError.from({
    error: { message, code: -32000, data: { httpStatus } },
  } as never);

test("an ended session offers to sign in without losing the page", () => {
  const { error, action } = toSaveFailure(failWith(401, "Session ended"));
  assert.match(error, /still on this page/);
  assert.equal(action?.label, "Sign in");
});

test("other save problems keep their own explanation", () => {
  assert.deepEqual(toSaveFailure(failWith(400, "Steps form a circle")), {
    ok: false,
    error: "Steps form a circle",
  });
  assert.equal(toSaveFailure("odd").error, "Something went wrong");
});
