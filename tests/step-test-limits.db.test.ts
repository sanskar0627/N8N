import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

if (url) process.env.DATABASE_URL = url;

const load = async () =>
  await import("../src/features/executions/lib/test-executor");

const isRefused = ({ error }: { error?: string }) =>
  error?.startsWith("Too many step tests") === true;

after(async () => {
  if (!url) return;
  await (await import("../src/lib/db")).default.$disconnect();
});

test("one person can test five steps at the same time", options, async () => {
  const { executeNodeForTest } = await load();
  const run = (userId: string) =>
    executeNodeForTest({ userId, workflowId: randomUUID(), nodeId: "none" });

  const answers = await Promise.all([
    ...Array.from({ length: 8 }, () => run("busy")),
    run("other"),
  ]);
  assert.deepEqual(answers.map(isRefused), [
    false,
    false,
    false,
    false,
    false,
    true,
    true,
    true,
    false,
  ]);
  assert.equal(isRefused(await run("busy")), false);
});

test("one person can test sixty steps a minute", options, async () => {
  const { executeNodeForTest } = await load();
  let refused = 0;
  for (let index = 0; index < 70; index++) {
    const answer = await executeNodeForTest({
      userId: "steady",
      workflowId: randomUUID(),
      nodeId: "none",
    });
    if (isRefused(answer)) refused++;
  }
  assert.ok(refused >= 5 && refused <= 10, `refused ${refused}`);
});
