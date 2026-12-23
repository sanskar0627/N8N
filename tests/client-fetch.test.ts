import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import {
  CONNECTION_ERROR_MESSAGE,
  fetchWithClearErrors,
} from "@/trpc/client-fetch";
import { makeQueryClient } from "@/trpc/query-client";

afterEach(() => mock.restoreAll());

test("a lost connection is explained in plain words", async () => {
  mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Failed to fetch");
  });
  await assert.rejects(fetchWithClearErrors("http://app.test"), {
    message: CONNECTION_ERROR_MESSAGE,
  });
});

test("a cancelled request stays a cancelled request", async () => {
  const failure = new DOMException("Aborted", "AbortError");
  mock.method(globalThis, "fetch", async () => {
    throw failure;
  });
  await assert.rejects(
    fetchWithClearErrors("http://app.test", { signal: AbortSignal.abort() }),
    (error) => error === failure,
  );
});

test("actions fail right away when offline instead of waiting silently", () => {
  const { mutations } = makeQueryClient().getDefaultOptions();
  assert.equal(mutations?.networkMode, "always");
});
