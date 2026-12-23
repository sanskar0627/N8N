import assert from "node:assert/strict";
import test from "node:test";
import { getConditionProblem } from "../src/features/executions/components/condition/config";
import {
  evaluateCondition,
  findConditionWarnings,
} from "../src/features/executions/components/condition/evaluate";
import { conditionFormSchema } from "../src/features/executions/components/condition/schema";
import { createBranchTracker } from "../src/features/executions/lib/branch-tracker";
import { buildExecutionPlan } from "../src/features/executions/lib/workflow-plan";

const context = {
  http: {
    status: 200,
    httpResponse: {
      data: {
        title: "Hello World",
        price: "1,250.50",
        id: "12345678901234567890",
        tags: ["Red", "blue"],
        none: [],
        nothing: null,
        empty: {},
        active: true,
        closed: false,
      },
    },
  },
  ai: { text: "  Yes.  " },
};

const check = (
  value: string,
  operator: string,
  compare = "",
  extra: Record<string, unknown> = {},
) =>
  evaluateCondition(
    { rules: [{ value, operator, compare }], ...extra },
    context,
  );
const field = (name: string) => `{{http.httpResponse.data.${name}}}`;

test("compares text without caring about capitals or spaces", () => {
  assert.equal(check(field("title"), "is", " hello world "), true);
  assert.equal(
    check(field("title"), "is", "hello world", { matchCase: true }),
    false,
  );
  assert.equal(check(field("title"), "is_not", "hello"), true);
  assert.equal(check(field("title"), "contains", "WORLD"), true);
  assert.equal(check(field("title"), "not_contains", "bye"), true);
  assert.equal(check(field("title"), "starts_with", "hell"), true);
  assert.equal(check(field("tags"), "contains", "red"), true);
  assert.equal(
    check("{{json http.httpResponse.data.title}}", "is", "hello world"),
    true,
  );
  assert.equal(check(field("title"), "contains", "{{missing}}"), false);
});

test("compares numbers as numbers", () => {
  assert.equal(check("{{http.status}}", "is", "200.0"), true);
  assert.equal(check("{{http.status}}", "greater_than", "99"), true);
  assert.equal(check("{{http.status}}", "less_than", "1000"), true);
  assert.equal(check(field("price"), "greater_than", "1000"), true);
  assert.equal(check(field("id"), "is", "12345678901234567891"), false);
  assert.equal(check(field("title"), "greater_than", "1"), false);
  assert.equal(check("{{missing}}", "less_than", "1"), false);
  assert.equal(check("-5", "less_than", "0"), true);
});

test("understands blank, true and false values", () => {
  for (const name of ["none", "nothing", "empty", "missing"]) {
    assert.equal(check(field(name), "is_empty"), true, name);
    assert.equal(check(field(name), "is_not_empty"), false, name);
  }
  assert.equal(check(field("tags"), "is_not_empty"), true);
  assert.equal(check(field("closed"), "is_empty"), false);
  assert.equal(check(field("active"), "is_true"), true);
  assert.equal(check(field("closed"), "is_false"), true);
  assert.equal(check("{{ai.text}}", "is_true"), true);
  assert.equal(check("maybe", "is_true"), false);
  assert.equal(check("maybe", "is_false"), false);
});

test("combines rules with all or any", () => {
  const rules = [
    { value: "{{http.status}}", operator: "is", compare: "200" },
    { value: field("title"), operator: "is", compare: "nope" },
  ];
  assert.equal(evaluateCondition({ rules, match: "all" }, context), false);
  assert.equal(evaluateCondition({ rules, match: "any" }, context), true);
});

test("warns about missing data and text that should be a number", () => {
  const warn = (value: string, operator: string, compare = "5") =>
    findConditionWarnings(
      { data: { variableName: "c", rules: [{ value, operator, compare }] } },
      context,
      ["slack"],
    );

  assert.deepEqual(warn("{{gone.x}}", "is_empty"), []);
  assert.deepEqual(warn(field("empty"), "is"), []);
  assert.match(warn("{{gone.x}}", "is")[0], /has no value/);
  assert.match(warn("{{slack.x}}", "is")[0], /step was skipped/);
  assert.match(warn(field("title"), "less_than")[0], /not a number/);
});

test("a condition says what is still missing", () => {
  const rule = { value: "{{a}}", operator: "is", compare: "" };
  assert.match(getConditionProblem(undefined) ?? "", /what to check/);
  assert.match(getConditionProblem([rule]) ?? "", /compare/);
  assert.match(
    getConditionProblem([{ ...rule, operator: "matches" }]) ?? "",
    /what to check/,
  );
  assert.equal(getConditionProblem([{ ...rule, operator: "is_empty" }]), null);

  const problems = (rules: unknown[]) =>
    conditionFormSchema
      .safeParse({ variableName: "c", match: "all", matchCase: false, rules })
      .error?.issues.map((issue) => issue.path.join("."));
  assert.deepEqual(problems([rule]), ["rules.0.compare"]);
  assert.deepEqual(
    problems([{ ...rule, operator: "greater_than", compare: "$5" }]),
    ["rules.0.compare"],
  );
  assert.deepEqual(
    problems([{ value: "{{a", operator: "is_true", compare: "" }]),
    ["rules.0.value"],
  );
});

const condition = (id: string) => ({
  id,
  type: "CONDITION",
  data: { variableName: id },
});
const step = (id: string) => ({
  id,
  type: "SLACK",
  data: { variableName: id },
});
const link = (
  fromNodeId: string,
  toNodeId: string,
  fromOutput = "source-1",
) => ({
  fromNodeId,
  toNodeId,
  fromOutput,
});

const walk = (
  nodes: Array<{ id: string; type: string; data?: unknown }>,
  connections: ReturnType<typeof link>[],
  answers: Record<string, boolean>,
) => {
  const trigger = { id: "t", type: "MANUAL_TRIGGER" };
  const plan = buildExecutionPlan([...nodes, trigger], connections);
  const branches = createBranchTracker(plan, connections);
  const ran: string[] = [];
  const skipped: string[] = [];
  for (const node of plan) {
    if (branches.isSkipped(node.id)) continue;
    ran.push(node.id);
    const context = { [node.id]: { result: answers[node.id] } };
    skipped.push(...branches.finish(node, context).skippedIds);
  }
  assert.equal(new Set(skipped).size, skipped.length);
  assert.equal(ran.length + skipped.length, plan.length);
  assert.deepEqual(branches.getSkippedNames().sort(), [...skipped].sort());
  return { ran: ran.sort().join(), skipped: skipped.sort().join() };
};

test("runs only the chosen branch and what follows it", () => {
  const nodes = [condition("c"), step("a"), step("a2"), step("b"), step("b2")];
  const links = [
    link("t", "c"),
    link("c", "a", "yes"),
    link("a", "a2"),
    link("c", "b", "no"),
    link("b", "b2"),
  ];
  assert.deepEqual(walk(nodes, links, { c: true }), {
    ran: "a,a2,c,t",
    skipped: "b,b2",
  });
  assert.deepEqual(walk(nodes, links, { c: false }), {
    ran: "b,b2,c,t",
    skipped: "a,a2",
  });
});

test("a step where branches meet runs once", () => {
  const nodes = [condition("c"), step("a"), step("b"), step("end")];
  const links = [
    link("t", "c"),
    link("c", "a", "yes"),
    link("c", "b", "no"),
    link("a", "end"),
    link("b", "end"),
  ];
  assert.equal(walk(nodes, links, { c: true }).ran, "a,c,end,t");
  assert.equal(walk(nodes, links, { c: false }).ran, "b,c,end,t");

  const direct = [link("t", "c"), link("c", "a", "yes"), link("c", "a", "no")];
  for (const answer of [true, false]) {
    assert.equal(
      walk([condition("c"), step("a")], direct, { c: answer }).ran,
      "a,c,t",
    );
  }
});

test("nested conditions skip everything behind the path not taken", () => {
  const nodes = [
    condition("c1"),
    condition("c2"),
    step("yy"),
    step("yn"),
    step("n"),
    step("end"),
  ];
  const links = [
    link("t", "c1"),
    link("c1", "c2", "yes"),
    link("c1", "n", "no"),
    link("c2", "yy", "yes"),
    link("c2", "yn", "no"),
    link("yy", "end"),
    link("n", "end"),
  ];
  assert.deepEqual(walk(nodes, links, { c1: true, c2: false }), {
    ran: "c1,c2,t,yn",
    skipped: "end,n,yy",
  });
  assert.deepEqual(walk(nodes, links, { c1: false }), {
    ran: "c1,end,n,t",
    skipped: "c2,yn,yy",
  });
});

test("older workflows run every step, whatever their handles are called", () => {
  const nodes = [step("a"), step("b"), step("d")];
  for (const handle of ["main", "source-1", "no", ""]) {
    const links = [
      link("t", "a", handle),
      link("t", "b", handle),
      link("a", "d", handle),
      link("b", "d", handle),
      link("b", "d", "main"),
    ];
    assert.deepEqual(walk(nodes, links, {}), { ran: "a,b,d,t", skipped: "" });
  }
});

test("mixed text goes through the shared template rules", () => {
  assert.equal(check("{{http.status}}{{http.status}}", "is", "200200"), true);
  assert.equal(check("Code {{http.status}}", "is", "code 200"), true);
  assert.throws(
    () => check(`x${"{{http.status}}".repeat(20_000)}`, "is", "1"),
    /Invalid template in condition/,
  );
});
