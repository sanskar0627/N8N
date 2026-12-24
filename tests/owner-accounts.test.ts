import assert from "node:assert/strict";
import test from "node:test";
import { createCustomerStateCache } from "../src/lib/polar-state-cache";

process.env.OWNER_EMAILS = " Me@Example.com, partner@example.com,, ";
process.env.POLAR_ACCESS_TOKEN = "";

const account = (email: string, emailVerified = true) => ({
  id: email,
  email,
  emailVerified,
});

test("owner accounts have Pro only with a verified address", async () => {
  const { hasActivePlan } = await import("../src/lib/polar-customer");
  const { isOwnerAccount } = await import("../src/lib/owner-accounts");
  assert.equal(await hasActivePlan(account("me@example.com")), "active");
  assert.equal(await hasActivePlan(account("Partner@example.com")), "active");
  assert.equal(isOwnerAccount(account("me@example.com", false)), false);
  assert.equal(isOwnerAccount(account("example.com")), false);
  assert.equal(isOwnerAccount(account("")), false);
});

test("no owners are set by default", async () => {
  const { isOwnerAccount } = await import("../src/lib/owner-accounts");
  const saved = process.env.OWNER_EMAILS;
  delete process.env.OWNER_EMAILS;
  assert.equal(isOwnerAccount(account("me@example.com")), false);
  assert.equal(isOwnerAccount(account("")), false);
  process.env.OWNER_EMAILS = saved;
});

test("background checks go easy on Polar", async () => {
  let time = 0;
  let calls = 0;
  let answer: { paid: boolean } | null = { paid: false };
  const cache = createCustomerStateCache(
    async () => {
      calls++;
      return answer;
    },
    (state: { paid: boolean }) => state.paid,
    () => time,
  );
  const user = { id: "user" };
  const check = () => cache.get(user, { background: true });

  await check();
  time += 9 * 60_000;
  await check();
  assert.equal(calls, 1);

  time += 2 * 60_000;
  answer = null;
  assert.equal(await check(), null);
  assert.equal(await check(), null);
  assert.equal(calls, 2);

  answer = { paid: true };
  assert.deepEqual(await cache.get(user), { paid: true });
  assert.deepEqual(await check(), { paid: true });
  assert.equal(calls, 3);
});
