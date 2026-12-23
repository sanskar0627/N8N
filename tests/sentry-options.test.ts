import assert from "node:assert/strict";
import { test } from "node:test";
import { isLocalAddress } from "../src/lib/sentry-options";

test("copies running on this machine do not report errors", () => {
  assert.equal(isLocalAddress("http://localhost:3969"), true);
  assert.equal(isLocalAddress("http://127.0.0.1:3000"), true);
  assert.equal(isLocalAddress("https://m9m.sanskarshukla.com"), false);
  assert.equal(isLocalAddress(undefined), false);
});
