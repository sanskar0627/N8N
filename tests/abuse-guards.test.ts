import assert from "node:assert/strict";
import test from "node:test";
import {
  getConditionProblem,
  readConditionRules,
} from "../src/features/executions/components/condition/config";
import { evaluateCondition } from "../src/features/executions/components/condition/evaluate";
import { parseAddress } from "../src/features/executions/components/email/address";
import {
  hasTooManyRuns,
  withRunSlot,
} from "../src/features/executions/lib/run-slots";
import { summarizeStepValue } from "../src/features/executions/lib/step-summary";
import {
  getSafeHeaders,
  isLinkPreview,
  parseWebhookBody,
} from "../src/features/triggers/components/webhook-trigger/request";
import {
  HOPS_HEADER,
  isLoop,
  markWorkflowCall,
  readHops,
} from "../src/features/triggers/lib/loop-guard";
import { copyNodeData } from "../src/features/workflows/server/graph";

const check = (value: string, operator: string, compare = "7") =>
  evaluateCondition(
    { rules: [{ value: "{{a}}", operator, compare }] },
    { a: value },
  );

test("hostile text cannot hold up the server", async () => {
  const size = 120_000;
  const form = new TextEncoder().encode("a&".repeat(size));
  const startedAt = performance.now();
  const body = await parseWebhookBody(
    form,
    "application/x-www-form-urlencoded",
  );
  assert.equal((body as { a: string[] }).a.length, size);
  assert.equal(check(`${"1".repeat(size)}x`, "is"), false);
  assert.equal(check(`${"!".repeat(size)}a`, "is_true"), false);
  assert.equal(parseAddress(`a${"\u00a0".repeat(size)}b`), null);
  copyNodeData({
    type: "HTTP_REQUEST",
    data: { endpoint: "?".repeat(size) },
  });
  summarizeStepValue(null, "<title".repeat(size / 6));
  assert.ok(performance.now() - startedAt < 2_000);
});

test("repeated form fields become a list and single ones do not", async () => {
  const parse = (text: string) =>
    parseWebhookBody(
      new TextEncoder().encode(text),
      "application/x-www-form-urlencoded",
    );
  assert.deepEqual(await parse("a=1&b=2&a=3&a=4"), {
    a: ["1", "3", "4"],
    b: "2",
  });
  await parse("__proto__=1&constructor=2");
  assert.equal(Object.hasOwn(Object.prototype, "1"), false);
});

test("codes with leading zeros are not numbers", () => {
  assert.equal(check("007", "is"), false);
  assert.equal(check("007", "is", "007"), true);
  assert.equal(check("7.0", "is"), true);
  assert.equal(check("7.", "is"), true);
  assert.equal(check("0.5", "is", ".5"), true);
});

test("a condition has a limited number of checks", () => {
  const rules = Array.from({ length: 21 }, () => ({
    value: "a",
    operator: "is",
    compare: "a",
  }));
  assert.match(getConditionProblem(rules) ?? "", /up to 20/);
  assert.equal(getConditionProblem(rules.slice(1)), null);
  assert.equal(readConditionRules(rules).length, 20);
});

test("link previews do not start runs, real callers do", () => {
  const isPreview = (method: string, headers: Record<string, string>) =>
    isLinkPreview(method, new Headers(headers));
  assert.ok(isPreview("GET", { "sec-purpose": "prefetch;prerender" }));
  assert.ok(
    isPreview("GET", { "user-agent": "TelegramBot (like TwitterBot)" }),
  );
  assert.ok(isPreview("GET", { "user-agent": "Slackbot-LinkExpanding 1.0" }));
  assert.ok(!isPreview("POST", { "user-agent": "Discordbot/2.0" }));
  assert.ok(!isPreview("GET", { "user-agent": "UptimeRobot/2.0" }));
  assert.ok(!isPreview("GET", { "user-agent": "Mozilla/5.0" }));
});

test("workflows that call each other are stopped after a few rounds", () => {
  let hops = 0;
  let rounds = 0;
  while (!isLoop(hops) && rounds < 50) {
    const headers = new Headers({ [HOPS_HEADER]: "0" });
    markWorkflowCall(
      new URL("https://m9m.example/api/webhooks/in/a"),
      headers,
      hops,
    );
    hops = readHops(headers);
    rounds++;
  }
  assert.equal(rounds, 6);

  const other = new Headers();
  markWorkflowCall(new URL("https://api.example/things"), other, 3);
  assert.equal(other.has(HOPS_HEADER), false);
  for (const value of ["-1", "x", "1.5"]) {
    assert.equal(readHops(new Headers({ [HOPS_HEADER]: value })), 0);
  }
  assert.deepEqual(getSafeHeaders(new Headers({ [HOPS_HEADER]: "2" })), {});
});

test("one person's runs take turns and stop piling up", async () => {
  const releases: Array<() => void> = [];
  let running = 0;
  let most = 0;
  const work = async () => {
    running++;
    most = Math.max(most, running);
    await new Promise<void>((resolve) => releases.push(resolve));
    running--;
  };
  const runs = Array.from({ length: 60 }, () => withRunSlot("busy", work));
  assert.equal(hasTooManyRuns("busy"), true);
  assert.equal(hasTooManyRuns("someone else"), false);
  await withRunSlot("someone else", async () => {});

  const failing = withRunSlot("failing", async () => {
    throw new Error("no");
  });
  await assert.rejects(failing, /no/);

  let finished = false;
  const all = Promise.all(runs).then(() => {
    finished = true;
  });
  while (!finished) {
    for (const release of releases.splice(0)) release();
    await new Promise((resolve) => setImmediate(resolve));
  }
  await all;
  assert.equal(most, 10);
  assert.equal(hasTooManyRuns("busy"), false);
});
