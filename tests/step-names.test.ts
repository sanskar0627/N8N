import assert from "node:assert/strict";
import test from "node:test";
import { NonRetriableError } from "inngest";
import {
  getCanvasFingerprint,
  normalizeCanvas,
} from "../src/features/editor/lib/canvas-snapshot";
import { createEdge, getRunBlocker } from "../src/features/editor/lib/graph";
import { getSetupTasks } from "../src/features/editor/lib/setup-guide";
import {
  getStepCopyName,
  getStepLabel,
  toStepNameData,
} from "../src/features/editor/lib/step-name";
import { getUpstreamVariables } from "../src/features/editor/lib/variables";
import { runNode } from "../src/features/executions/lib/run-node";
import { addStepName } from "../src/features/executions/lib/step-error-name";
import { getStepResults } from "../src/features/executions/lib/step-results";
import { withoutStepPrefix } from "../src/features/executions/lib/step-summary";
import { extractTemplateVariables } from "../src/features/executions/lib/template-variables";
import { findTemplateWarnings } from "../src/features/executions/lib/template-warnings";
import {
  copyNodeData,
  findGraphProblem,
} from "../src/features/workflows/server/graph";
import {
  buildWorkflowFile,
  readWorkflowFile,
} from "../src/features/workflows/server/workflow-file";
import { NodeType } from "../src/generated/prisma/enums";

const step = (
  id: string,
  type: NodeType,
  data: Record<string, unknown> = {},
) => ({ id, type, position: { x: id.length * 200, y: 0 }, data });

const weather = step("weather", NodeType.HTTP_REQUEST, {
  variableName: "weather",
  stepName: "  Weather\n below ",
});

test("a step shows its own name, or what kind of step it is", () => {
  assert.equal(getStepLabel(weather), "Weather below");
  for (const stepName of [undefined, "", "   ", 7, null]) {
    assert.equal(
      getStepLabel({ type: NodeType.HTTP_REQUEST, data: { stepName } }),
      "HTTP Request",
    );
  }
  const long = getStepLabel({ data: { stepName: `${"a".repeat(59)}😀` } });
  assert.ok(long.length <= 60 && long.isWellFormed());
  assert.deepEqual(toStepNameData("  "), { stepName: undefined });
  assert.equal(getStepCopyName({ data: { stepName: "Rate" } }), "Rate (copy)");
  assert.equal(getStepCopyName({ data: {} }), "");
  assert.equal(
    getStepCopyName({ data: { stepName: "a".repeat(60) } }).length,
    60,
  );
});

test("names reach the canvas, picker, setup list, run check and results", () => {
  const start = step("s", NodeType.MANUAL_TRIGGER, { stepName: "Go" });
  const next = step("later-on", NodeType.SLACK, { stepName: "Tell the team" });
  const nodes = [start, weather, next];
  const edges = [createEdge("s", "weather"), createEdge("weather", "later-on")];

  const canvas = normalizeCanvas("w", { nodes, edges });
  assert.deepEqual(
    canvas.nodes.map((node) => node.ariaLabel),
    ["Go", "Weather below", "Tell the team"],
  );
  assert.equal(normalizeCanvas("w", canvas).nodes[1], canvas.nodes[1]);
  assert.equal(
    getUpstreamVariables("later-on", nodes, edges)[0].label,
    "Weather below",
  );
  assert.ok(
    getSetupTasks(nodes).some(({ label }) => label === "Tell the team"),
  );
  assert.match(
    getRunBlocker(nodes, edges)?.message ?? "",
    /^Weather below isn't ready: add a URL/,
  );
  const results = getStepResults(
    nodes,
    edges.map(({ source, target }) => ({
      fromNodeId: source,
      toNodeId: target,
    })),
    { status: "SUCCESS", output: { weather: 1 }, isWorkflowChanged: false },
  );
  assert.deepEqual(
    results.map(({ label }) => label),
    ["Go", "Weather below", "Tell the team"],
  );
});

test("a cleared name leaves no trace that counts as a change", () => {
  const plain = step("a", NodeType.SLACK, { content: "x" });
  const cleared = { ...plain, data: { ...plain.data, ...toStepNameData("") } };
  assert.equal(
    getCanvasFingerprint({ nodes: [plain], edges: [] }),
    getCanvasFingerprint({ nodes: [cleared], edges: [] }),
  );
});

test("a name is never read as a template", () => {
  assert.deepEqual(
    extractTemplateVariables({ stepName: "{{a.b}}", content: "{{c}}" }),
    ["c"],
  );
  assert.deepEqual(
    findTemplateWarnings(
      {
        type: NodeType.SLACK,
        data: { stepName: "Tell all", content: "{{gone}}", variableName: "x" },
      },
      {},
    ),
    ['"Tell all": {{gone}} has no value, so it was left blank'],
  );
});

test("a failure names the step once and the run page can drop the name", async () => {
  const fail = (data: Record<string, unknown>) =>
    runNode({
      node: { id: "n", type: NodeType.HTTP_REQUEST, data },
      workflowId: "w",
      userId: "u",
      context: {},
    });
  await assert.rejects(fail({ variableName: "a" }), {
    message: "HTTP Request step: Add a URL.",
  });
  await assert.rejects(
    fail({ variableName: "a", stepName: 'Is "it" up?' }),
    (error: Error) => {
      assert.ok(error instanceof NonRetriableError);
      assert.equal(error.message, "\"Is 'it' up?\" step: Add a URL.");
      assert.equal(withoutStepPrefix(error.message), "Add a URL.");
      return true;
    },
  );

  const timeout = new Error('The "Rate" step took longer than 60 seconds.');
  addStepName(timeout, "Rate");
  assert.equal(timeout.message, 'The "Rate" step took longer than 60 seconds.');
});

test("names are saved, copied, downloaded and imported within the limit", () => {
  assert.equal(findGraphProblem([weather]), null);
  for (const stepName of ["a".repeat(61), 5]) {
    assert.match(
      findGraphProblem([step("a", NodeType.SLACK, { stepName })]) ?? "",
      /up to 60 characters/,
    );
  }
  const named = step("a", NodeType.HTTP_REQUEST, {
    variableName: "a",
    stepName: "Fetch it",
  });
  assert.equal(copyNodeData(named).stepName, "Fetch it");

  const file = buildWorkflowFile({ name: "x", nodes: [named], connection: [] });
  const text = JSON.stringify(file);
  assert.equal(readWorkflowFile(text).nodes[0].data?.stepName, "Fetch it");
  assert.throws(
    () => readWorkflowFile(text.replace("Fetch it", "a".repeat(61))),
    /stepName/,
  );
});
