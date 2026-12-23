import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { findEnvProblems } from "../src/lib/env-check";
import { containsText, listInput } from "../src/lib/list-input";
import { createCustomerStateCache } from "../src/lib/polar-state-cache";

const MINUTE = 60_000;
const user = { id: "user_1" };

const setup = () => {
  let time = 0;
  let calls = 0;
  let answer: { paid: boolean } | null = { paid: true };
  const cache = createCustomerStateCache(
    async () => {
      calls++;
      return answer;
    },
    (state: { paid: boolean }) => state.paid,
    () => time,
  );
  return {
    cache,
    calls: () => calls,
    wait: (ms: number) => {
      time += ms;
    },
    answer: (next: typeof answer) => {
      answer = next;
    },
  };
};

test("shares lookups and remembers a paid plan for a few minutes", async () => {
  const { cache, calls, wait } = setup();
  await Promise.all([cache.get(user), cache.get(user), cache.get(user)]);
  wait(4 * MINUTE);
  await cache.get(user);
  assert.equal(calls(), 1);
  wait(2 * MINUTE);
  await cache.get(user);
  assert.equal(calls(), 2);
});

test("rechecks a free plan before turning someone away", async () => {
  const { cache, answer } = setup();
  answer({ paid: false });
  await cache.get(user);
  answer({ paid: true });
  assert.deepEqual(await cache.get(user), { paid: false });
  assert.deepEqual(await cache.get(user, { recheckInactive: true }), {
    paid: true,
  });
});

test("keeps paying customers in during an outage, for a day", async () => {
  const { cache, answer, wait } = setup();
  await cache.get(user);
  answer(null);
  wait(60 * MINUTE);
  assert.deepEqual(await cache.get(user), { paid: true });
  wait(24 * 60 * MINUTE);
  assert.equal(await cache.get(user), null);
});

test("an outage never upgrades a free or unknown user", async () => {
  const { cache, answer, wait } = setup();
  answer(null);
  assert.equal(await cache.get(user), null);
  answer({ paid: false });
  await cache.get(user);
  answer(null);
  wait(MINUTE);
  assert.equal(await cache.get(user), null);
});

test("pulls list input into range", () => {
  const schema = z.object(listInput);
  assert.deepEqual(schema.parse({}), { page: 1, pageSize: 10, search: "" });
  assert.deepEqual(
    schema.parse({ page: -3, pageSize: 5_000, search: " a\0b " }),
    { page: 1, pageSize: 100, search: "ab" },
  );
  assert.equal(schema.parse({ page: 1e308 }).page, 100_000);
  assert.equal(containsText("50%_\\").contains, "50\\%\\_\\\\");
});

test("reports missing and unsafe settings at startup", () => {
  const good = {
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://x",
    BETTER_AUTH_SECRET: "s",
    BETTER_AUTH_URL: "https://m9m.example",
    ENCRYPTION_KEY: "0123456789abcdef",
  };
  assert.deepEqual(findEnvProblems(good), []);
  assert.match(
    findEnvProblems({ ...good, ENCRYPTION_KEY: " " })[0],
    /ENCRYPTION_KEY is not set/,
  );
  assert.match(
    findEnvProblems({ ...good, BETTER_AUTH_URL: "http://m9m.example" })[0],
    /Secure/,
  );
  assert.deepEqual(
    findEnvProblems({ ...good, BETTER_AUTH_URL: "http://localhost:3000" }),
    [],
  );
});
