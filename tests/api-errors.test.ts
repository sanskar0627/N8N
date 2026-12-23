import assert from "node:assert/strict";
import test from "node:test";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { EncryptionError } from "../src/lib/encryption";
import {
  GENERIC_ERROR_MESSAGE,
  isInternalMessage,
  notFoundAs,
  publicErrorMessage,
  toPublicError,
} from "../src/trpc/errors";
import { shouldRetryQuery } from "../src/trpc/query-client";

const internal = (cause: Error) =>
  new TRPCError({ code: "INTERNAL_SERVER_ERROR", cause });
const prismaError = (code: string) =>
  Object.assign(new Error("Invalid `prisma.workflow.update()`"), { code });

test("hides unexpected errors and keeps deliberate ones", () => {
  const raw = toPublicError(internal(new Error("password=hunter2 at db:5432")));
  assert.equal(publicErrorMessage(raw), GENERIC_ERROR_MESSAGE);

  const deliberate = new TRPCError({ code: "FORBIDDEN", message: "Upgrade" });
  assert.equal(toPublicError(deliberate), deliberate);
  assert.equal(publicErrorMessage(deliberate), "Upgrade");
});

test("maps database errors to what they mean", () => {
  assert.equal(toPublicError(internal(prismaError("P2025"))).code, "NOT_FOUND");
  assert.equal(toPublicError(internal(prismaError("P2002"))).code, "CONFLICT");
  assert.equal(
    publicErrorMessage(toPublicError(internal(prismaError("P2010")))),
    GENERIC_ERROR_MESSAGE,
  );
});

test("lets encryption problems explain themselves", () => {
  const error = toPublicError(
    internal(new EncryptionError("ENCRYPTION_KEY is not set")),
  );
  assert.equal(publicErrorMessage(error), "ENCRYPTION_KEY is not set");
});

test("shows the first validation message instead of a JSON dump", () => {
  const { error } = z
    .object({ name: z.string().min(1, "Name is required") })
    .safeParse({ name: "" });
  assert.equal(
    publicErrorMessage(new TRPCError({ code: "BAD_REQUEST", cause: error })),
    "Name is required",
  );
});

test("turns a missing row into a named 404", async () => {
  await assert.rejects(
    notFoundAs(Promise.reject(prismaError("P2025")), "Workflow not found"),
    { code: "NOT_FOUND", message: "Workflow not found" },
  );
  assert.equal(await notFoundAs(Promise.resolve(1), "x"), 1);
});

test("tells node errors apart from runtime text", () => {
  assert.equal(isInternalMessage("Invalid `prisma.node.find()`"), true);
  assert.equal(isInternalMessage("Request failed with status 500"), false);
});

test("retries outages but not refusals", () => {
  const error = (httpStatus: number) => ({ data: { httpStatus } });
  assert.equal(shouldRetryQuery(0, error(404)), false);
  assert.equal(shouldRetryQuery(0, error(401)), false);
  assert.equal(shouldRetryQuery(0, error(429)), true);
  assert.equal(shouldRetryQuery(0, error(503)), true);
  assert.equal(shouldRetryQuery(0, new Error("offline")), true);
  assert.equal(shouldRetryQuery(2, error(503)), false);
});
