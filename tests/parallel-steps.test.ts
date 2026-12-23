import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { createBranchTracker } from "../src/features/executions/lib/branch-tracker";
import { runNode } from "../src/features/executions/lib/run-node";
import {
  describeOutcome,
  MAX_STEPS_AT_ONCE,
  runSteps,
} from "../src/features/executions/lib/run-steps";
import {
  type StatusMessage,
  subscribeToWorkflow,
} from "../src/features/executions/lib/status-bus";
import { findStepDependencies } from "../src/features/executions/lib/step-dependencies";
import { getStepResults } from "../src/features/executions/lib/step-results";
import { findStepWarnings } from "../src/features/executions/lib/step-warnings";
import { toStoredOutput } from "../src/features/executions/lib/stored-output";
import {
  buildExecutionPlan,
  type PlanConnection,
  type PlanNode,
} from "../src/features/executions/lib/workflow-plan";
import type { WorkflowContext } from "../src/features/executions/types";

const trigger: PlanNode = { id: "t", type: "MANUAL_TRIGGER", data: {} };

const write = (id: string, content = id, variableName = id): PlanNode => ({
  id,
  type: "SET_DATA",
  data: { variableName, mode: "text", content },
});

const link = (
  fromNodeId: string,
  toNodeId: string,
  fromOutput = "main",
): PlanConnection => ({ fromNodeId, toNodeId, fromOutput });

const fanOut = (ids: string[]) => ids.map((id) => link("t", id));

const execute = (node: PlanNode, context: WorkflowContext) =>
  runNode({ node, workflowId: "w", userId: "u", context });

let runCount = 0;

const run = async (
  nodes: PlanNode[],
  connections: PlanConnection[],
  runStep: (
    node: PlanNode,
    context: WorkflowContext,
  ) => Promise<WorkflowContext> = execute,
  extra: { maxAtOnce?: number; initialData?: WorkflowContext } = {},
) => {
  const workflowId = `parallel-${runCount++}`;
  const events: StatusMessage[] = [];
  const stop = subscribeToWorkflow(workflowId, (event) => events.push(event));
  const outcome = await runSteps({
    workflowId,
    executionId: "e",
    nodes: buildExecutionPlan(nodes, connections),
    connections,
    runStep,
    ...extra,
  });
  stop();
  const statuses: Record<string, string> = {};
  for (const event of events) {
    if (event.type === "node")
      statuses[event.nodeId] = event.branch ?? event.status;
  }
  return { ...outcome, events, statuses };
};

const runOneByOne = async (
  nodes: PlanNode[],
  connections: PlanConnection[],
  initialData: WorkflowContext,
) => {
  const branches = createBranchTracker(nodes, connections);
  const statuses: Record<string, string> = {};
  const warnings: string[] = [];
  let context = { ...initialData };
  for (const node of nodes) {
    if (branches.isSkipped(node.id)) continue;
    warnings.push(
      ...findStepWarnings(node, context, branches.getSkippedNames()),
    );
    context = await execute(node, context);
    const { branch, skippedIds } = branches.finish(node, context);
    statuses[node.id] = branch ?? "success";
    for (const id of skippedIds) statuses[id] = "skipped";
  }
  return { context, warnings, statuses, skipped: branches.getSkippedNames() };
};

const createRandom = (seed: number) => {
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
  return {
    chance: (likelihood: number) => next() < likelihood,
    below: (limit: number) => Math.floor(next() * limit),
  };
};

const buildRandomGraph = (seed: number) => {
  const random = createRandom(seed);
  const size = 3 + random.below(16);
  const nameOf = (index: number) => `v${index}`;
  const nodes: PlanNode[] = [trigger];
  const connections: PlanConnection[] = [];

  const reference = () => {
    const name = nameOf(random.below(size + 1));
    const kinds = [
      `{{${name}.text}}`,
      `{{json ${name}}}`,
      `{{#if ${name}}}{{${name}.text}}{{else}}none{{/if}}`,
      `{{#with ${name}}}{{text}}{{matched}}{{/with}}`,
      `{{@root.${name}.text}}`,
      `{{#each start.list}}{{this}}{{../${name}.text}}{{/each}}`,
      `{{#with ${name}}}{{json ..}}{{/with}}`,
      "{{start.name}}",
      "{{json this}}",
      "{{json @root}}",
      `{{#with (lookup this "${name}")}}{{text}}{{/with}}`,
    ];
    return kinds[random.below(kinds.length)];
  };

  for (let index = 1; index <= size; index++) {
    const id = `n${index}`;
    const variableName = random.chance(0.08)
      ? nameOf(1 + random.below(index))
      : nameOf(index);
    nodes.push(
      random.chance(0.35)
        ? {
            id,
            type: "CONDITION",
            data: {
              variableName,
              rules: [
                {
                  value: random.chance(0.4) ? reference() : "a",
                  operator: random.chance(0.5) ? "contains" : "is_not_empty",
                  compare: random.chance(0.5) ? "a" : "b",
                },
              ],
            },
          }
        : write(
            id,
            `${id} ${random.chance(0.6) ? reference() : ""}`,
            variableName,
          ),
    );
    const parents = 1 + random.below(3);
    for (let count = 0; count < parents; count++) {
      const from = nodes[random.below(index)];
      connections.push(link(from.id, id, random.chance(0.5) ? "yes" : "no"));
    }
  }
  const shuffled = nodes
    .map((node) => ({ node, order: random.below(1_000) }))
    .sort((first, second) => first.order - second.order)
    .map(({ node }) => node);
  return { nodes: shuffled, connections, random };
};

const withoutReason = (warnings: string[]) =>
  warnings.map((warning) =>
    warning.replace(/ (?:was left blank because|has no value, so).*/, ""),
  );

test("random workflows give the same result as running one by one", async () => {
  const initialData = { start: { name: "Ada", list: [1, 2] } };
  let mostAtOnce = 0;
  let skippedSteps = 0;

  for (let seed = 1; seed <= 400; seed++) {
    const { nodes, connections, random } = buildRandomGraph(seed);
    const plan = buildExecutionPlan(nodes, connections);
    const expected = await runOneByOne(plan, connections, initialData);
    let active = 0;
    const settled = new Set<string>();

    const actual = await run(
      nodes,
      connections,
      async (node, context) => {
        active++;
        mostAtOnce = Math.max(mostAtOnce, active);
        for (const { fromNodeId, toNodeId } of connections) {
          if (toNodeId !== node.id) continue;
          assert.ok(
            settled.has(fromNodeId) ||
              expected.statuses[fromNodeId] === "skipped",
            `seed ${seed}: ${node.id} started before ${fromNodeId}`,
          );
        }
        const pause = random.below(4);
        if (pause > 0) await sleep(pause);
        const result = await execute(node, context);
        settled.add(node.id);
        active--;
        return result;
      },
      { initialData },
    );

    assert.deepEqual(actual.failures, [], `seed ${seed}`);
    assert.equal(
      JSON.stringify(actual.context),
      JSON.stringify(expected.context),
      `seed ${seed}`,
    );
    assert.deepEqual(actual.skipped, expected.skipped, `seed ${seed}`);
    assert.deepEqual(actual.statuses, expected.statuses, `seed ${seed}`);
    assert.deepEqual(
      withoutReason(actual.warnings),
      withoutReason(expected.warnings),
      `seed ${seed}`,
    );
    skippedSteps += actual.skipped.length;
  }
  assert.ok(mostAtOnce > 1 && mostAtOnce <= MAX_STEPS_AT_ONCE);
  assert.ok(skippedSteps > 100);
});

test("independent steps run together, up to the limit", async () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g"];
  const nodes = [trigger, ...ids.map((id) => write(id)), write("end")];
  const connections = [...fanOut(ids), ...ids.map((id) => link(id, "end"))];
  let active = 0;
  let mostAtOnce = 0;
  const runStep = async (node: PlanNode, context: WorkflowContext) => {
    active++;
    mostAtOnce = Math.max(mostAtOnce, active);
    await sleep(20);
    active--;
    return execute(node, context);
  };

  const { context } = await run(nodes, connections, runStep);
  assert.equal(mostAtOnce, MAX_STEPS_AT_ONCE);
  assert.deepEqual(new Set(Object.keys(context)), new Set([...ids, "end"]));

  mostAtOnce = 0;
  await run(nodes, connections, runStep, { maxAtOnce: 1 });
  assert.equal(mostAtOnce, 1);
});

test("a step only sees its own path, and steps never overwrite each other", async () => {
  const seen: Record<string, string[]> = {};
  const { context } = await run(
    [trigger, write("a"), write("b"), write("afterA"), write("join")],
    [
      ...fanOut(["a", "b"]),
      link("a", "afterA"),
      link("afterA", "join"),
      link("b", "join"),
    ],
    async (node, visible) => {
      seen[node.id] = Object.keys(visible).sort();
      if (node.id === "b") await sleep(20);
      return { ...(await execute(node, visible)), start: "changed" };
    },
    { initialData: { start: 1 } },
  );
  assert.deepEqual(seen, {
    t: ["start"],
    a: ["start"],
    b: ["start"],
    afterA: ["a", "start"],
    join: ["a", "afterA", "b", "start"],
  });
  assert.equal(context.start, 1);
  assert.deepEqual(context.b, { text: "b" });
});

test("a step waits for an unconnected step it takes data from", async () => {
  const connections = fanOut(["x", "y"]);
  const [, first, second] = buildExecutionPlan(
    [trigger, write("x"), write("y")],
    connections,
  ).map(({ id }) => id);
  const { context, warnings } = await run(
    [trigger, write(first, "early"), write(second, `Got {{${first}.text}}`)],
    connections,
    async (node, visible) => {
      if (node.id === first) await sleep(30);
      return execute(node, visible);
    },
  );
  assert.deepEqual(context[second], { text: "Got early" });
  assert.deepEqual(warnings, []);
});

test("data taken from each other never blocks a run", async () => {
  const { context, warnings, failures } = await run(
    [
      trigger,
      write("a", "{{b.text}}{{a.text}}"),
      write("b", "{{a.text}}{{b.text}}"),
    ],
    fanOut(["a", "b"]),
  );
  assert.deepEqual(failures, []);
  assert.deepEqual(Object.keys(context).sort(), ["a", "b"]);
  assert.equal(warnings.length, 3);
});

test("text that uses all data waits for every earlier step", () => {
  const nodes = [
    trigger,
    write("a"),
    write("all", "{{#each this}}{{@key}}{{/each}}"),
    write("inner", "{{#each a}}{{json this}}{{/each}}"),
  ];
  const { waitsFor } = findStepDependencies(
    nodes,
    fanOut(["a", "all", "inner"]),
  );
  assert.deepEqual([...waitsFor("all")], ["t", "a"]);
  assert.deepEqual([...waitsFor("inner")], ["t", "a"]);
  assert.deepEqual([...waitsFor("a")], ["t"]);
});

test("the first failure starts nothing new and lets running steps finish", async () => {
  const nodes = ["slow", "bad", "alsoBad", "afterSlow", "afterBad"].map((id) =>
    write(id),
  );
  nodes.unshift(trigger);
  const connections = [
    ...fanOut(["slow", "bad", "alsoBad"]),
    link("slow", "afterSlow"),
    link("bad", "afterBad"),
  ];
  const rejections: unknown[] = [];
  const onRejection = (reason: unknown) => rejections.push(reason);
  process.on("unhandledRejection", onRejection);
  const { failures, context, statuses, events } = await run(
    nodes,
    connections,
    async (node, visible) => {
      if (node.id === "bad") {
        await sleep(5);
        throw new Error("Slack step: refused");
      }
      if (node.id === "alsoBad") {
        await sleep(25);
        throw new Error("Email step: refused too");
      }
      if (node.id === "slow") await sleep(50);
      return execute(node, visible);
    },
  );
  await sleep(5);
  process.off("unhandledRejection", onRejection);

  assert.deepEqual(rejections, []);
  assert.deepEqual(
    failures.map(({ node }) => node.id),
    ["bad", "alsoBad"],
  );
  assert.deepEqual(context, { slow: { text: "slow" } });
  assert.deepEqual(statuses, {
    t: "success",
    slow: "success",
    bad: "error",
    alsoBad: "error",
  });
  assert.equal(events.filter((event) => event.type === "node").length, 8);

  const { error, failed } = describeOutcome(failures);
  assert.equal((error as Error).message, "Slack step: refused");
  const results = getStepResults(nodes, connections, {
    status: "FAILED",
    output: toStoredOutput(context, [], [], failed),
    isWorkflowChanged: false,
  });
  assert.deepEqual(
    Object.fromEntries(results.map((step) => [step.key, step.status])),
    {
      t: "done",
      slow: "done",
      bad: "failed",
      alsoBad: "failed",
      afterSlow: "skipped",
      afterBad: "skipped",
    },
  );
  assert.equal(
    results.find(({ key }) => key === "alsoBad")?.error,
    "Email step: refused too",
  );
});

test("a workflow of 500 steps is planned quickly", async () => {
  const nodes = [
    trigger,
    ...Array.from({ length: 499 }, (_, index) =>
      write(`s${index}`, index > 0 ? `{{s${index - 1}.text}}` : "start"),
    ),
  ];
  const connections = nodes
    .slice(1)
    .map(({ id }, index) => link(nodes[index].id, id));
  const startedAt = performance.now();
  const { context, failures } = await run(
    nodes,
    connections,
    async (node, visible) => ({
      ...visible,
      [node.id]: { text: Object.keys(visible).length },
    }),
  );
  assert.deepEqual(failures, []);
  assert.deepEqual(context.s498, { text: 498 });
  assert.ok(performance.now() - startedAt < 3_000);
});
