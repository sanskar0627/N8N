import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import type { ZodType } from "zod";
import { isCredentialNodeType } from "../src/features/credentials/config";
import {
  getSetupProblem,
  isTriggerType,
} from "../src/features/editor/lib/node-catalog";
import { getNodeHints } from "../src/features/editor/lib/node-hints";
import { getSetupTasks } from "../src/features/editor/lib/setup-guide";
import { getStepName } from "../src/features/editor/lib/step-name";
import { getUpstreamVariables } from "../src/features/editor/lib/variables";
import { isAiNodeType } from "../src/features/executions/components/ai-node/config";
import { aiNodeFormSchema } from "../src/features/executions/components/ai-node/schema";
import { conditionFormSchema } from "../src/features/executions/components/condition/schema";
import { emailFormSchema } from "../src/features/executions/components/email/schema";
import { httpRequestFormSchema } from "../src/features/executions/components/http-request/schema";
import { setDataFormSchema } from "../src/features/executions/components/set-data/schema";
import { telegramFormSchema } from "../src/features/executions/components/telegram/schema";
import { isWebhookMessageNodeType } from "../src/features/executions/components/webhook-message/config";
import { webhookMessageFormSchema } from "../src/features/executions/components/webhook-message/schema";
import { redactSecretsInText } from "../src/features/executions/lib/redact-execution-output";
import { resolveTemplate } from "../src/features/executions/lib/template";
import {
  collectNodeTemplates,
  extractTemplateVariables,
} from "../src/features/executions/lib/template-variables";
import { buildExecutionPlan } from "../src/features/executions/lib/workflow-plan";
import {
  toWorkflowFileText,
  type WorkflowFile,
} from "../src/features/workflows/lib/workflow-file";
import {
  cleanEdges,
  findGraphProblem,
} from "../src/features/workflows/server/graph";
import {
  buildWorkflowFile,
  readWorkflowFile,
} from "../src/features/workflows/server/workflow-file";
import { NodeType } from "../src/generated/prisma/enums";

const FOLDER = "showcase";
const FILES = readdirSync(FOLDER).filter((name) => name.endsWith(".m9m.json"));
const READY_TO_RUN = ["mission-control", "open-source-radar", "trip-decider"];

const SCHEMAS: Partial<Record<string, ZodType>> = {
  [NodeType.HTTP_REQUEST]: httpRequestFormSchema,
  [NodeType.CONDITION]: conditionFormSchema,
  [NodeType.TELEGRAM]: telegramFormSchema,
  [NodeType.EMAIL]: emailFormSchema,
  [NodeType.SET_DATA]: setDataFormSchema,
};

const getSchema = (type: string) =>
  isAiNodeType(type)
    ? aiNodeFormSchema
    : isWebhookMessageNodeType(type)
      ? webhookMessageFormSchema(type)
      : SCHEMAS[type];

const load = (file: string) => {
  const text = readFileSync(`${FOLDER}/${file}`, "utf8");
  const { name, nodes, edges } = readWorkflowFile(text);
  return {
    text,
    name,
    edges: edges.map((edge, index) => ({ ...edge, id: `${index}` })),
    nodes: nodes.map((node) => ({
      ...node,
      type: node.type as NodeType,
      data: node.data ?? {},
    })),
  };
};

type LoadedNode = ReturnType<typeof load>["nodes"][number];

const finishSetup = (node: LoadedNode): LoadedNode => ({
  ...node,
  data: {
    ...node.data,
    ...(isCredentialNodeType(node.type) ? { credentialId: "c" } : {}),
    ...(node.data.to === "" ? { to: "me@test.dev" } : {}),
    ...(node.data.chatId === "" ? { chatId: "42" } : {}),
  },
});

type Point = { x: number; y: number };
type Box = { left: number; right: number; top: number; bottom: number };

const NODE_SIZE = 60;
const LABEL_HEIGHT = 56;
const HANDLE_Y: Record<string, number> = { yes: 12, no: 48 };

const getBox = ({ x, y }: Point): Box => ({
  left: x - 20,
  right: x + NODE_SIZE + 20,
  top: y,
  bottom: y + NODE_SIZE + LABEL_HEIGHT,
});

const drawCurve = (from: Point, to: Point): Point[] => {
  const middle = (from.x + to.x) / 2;
  return Array.from({ length: 101 }, (_, index) => {
    const t = index / 100;
    const [a, b, c, d] = [
      (1 - t) ** 3,
      3 * (1 - t) ** 2 * t,
      3 * (1 - t) * t ** 2,
      t ** 3,
    ];
    return {
      x: a * from.x + b * middle + c * middle + d * to.x,
      y: a * from.y + b * from.y + c * to.y + d * to.y,
    };
  });
};

const areCrossing = (first: Point[], second: Point[]) => {
  const side = (a: Point, b: Point, c: Point) =>
    Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  return first.slice(1).some((b, i) =>
    second.slice(1).some((d, j) => {
      const [a, c] = [first[i], second[j]];
      return (
        side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
      );
    }),
  );
};

test("there are six showcase workflows", () => {
  assert.equal(FILES.length, 6);
  assert.equal(new Set(FILES.map((file) => load(file).name)).size, 6);
});

for (const file of FILES) {
  const id = file.replace(".m9m.json", "");

  test(`showcase "${id}" is complete`, () => {
    const { nodes, edges, text } = load(file);
    assert.ok(nodes.length >= 8 && nodes.length <= 16);
    assert.equal(findGraphProblem(nodes), null);
    assert.equal(cleanEdges(nodes, edges).length, edges.length);
    assert.equal(redactSecretsInText(text), text);
    assert.doesNotMatch(text, /credentialId|"sample"|"active": true/);

    const connections = edges.map(({ source, target }) => ({
      fromNodeId: source,
      toNodeId: target,
    }));
    const triggers = nodes.filter(({ type }) => isTriggerType(type));
    for (const trigger of triggers) {
      assert.equal(
        buildExecutionPlan(nodes, connections, trigger.id).length,
        nodes.length - triggers.length + 1,
      );
    }

    const names = nodes.map(getStepName);
    assert.ok(names.every(Boolean));
    assert.equal(new Set(names).size, nodes.length);

    const ready = nodes.map(finishSetup);
    assert.deepEqual(getNodeHints(ready, edges), {});
    for (const { type, data } of ready) {
      assert.equal(getSetupProblem(type, data), null);
      const result = getSchema(type)?.safeParse(data);
      assert.ok(result?.success ?? true, `${type}: ${result?.error}`);
    }
    if (READY_TO_RUN.includes(id)) {
      assert.deepEqual(getSetupTasks(nodes), []);
    }
  });

  test(`showcase "${id}" only uses data from earlier steps`, () => {
    const { nodes, edges } = load(file);
    for (const node of nodes) {
      for (const template of collectNodeTemplates(node.data)) {
        assert.doesNotThrow(() => resolveTemplate(template, {}), template);
      }
      const offered = getUpstreamVariables(node.id, nodes, edges).flatMap(
        (group) =>
          group.variables.flatMap(({ token }) =>
            extractTemplateVariables({ token }),
          ),
      );
      for (const path of extractTemplateVariables(node.data)) {
        assert.ok(
          offered.some(
            (known) => path === known || path.startsWith(`${known}.`),
          ),
          `${node.data.variableName} uses ${path}`,
        );
      }
    }
  });

  test(`showcase "${id}" is drawn without overlaps`, () => {
    const { nodes, edges } = load(file);
    const nameOf = (nodeId: string) => {
      const node = nodes.find((candidate) => candidate.id === nodeId);
      return String(node?.data.variableName ?? node?.type);
    };

    for (const [index, { position }] of nodes.entries()) {
      for (const other of nodes.slice(index + 1)) {
        assert.ok(
          Math.abs(position.x - other.position.x) >= 160 ||
            Math.abs(position.y - other.position.y) >= 140,
          `${nameOf(nodes[index].id)} is too close to ${nameOf(other.id)}`,
        );
      }
    }

    const byId = new Map(nodes.map((node) => [node.id, node]));
    const curves = edges.map(({ source, target, sourceHandle }) => {
      const from = byId.get(source) as LoadedNode;
      const to = byId.get(target) as LoadedNode;
      assert.ok(from.position.x < to.position.x);
      const points = drawCurve(
        {
          x: from.position.x + NODE_SIZE,
          y: from.position.y + (HANDLE_Y[sourceHandle ?? ""] ?? 30),
        },
        { x: to.position.x, y: to.position.y + 30 },
      );
      return { source, target, points };
    });

    for (const { source, target, points } of curves) {
      const label = `${nameOf(source)} to ${nameOf(target)}`;
      for (const node of nodes) {
        if (node.id === source || node.id === target) continue;
        const box = getBox(node.position);
        assert.ok(
          points.every(
            ({ x, y }) =>
              x < box.left || x > box.right || y < box.top || y > box.bottom,
          ),
          `${label} runs over ${nameOf(node.id)}`,
        );
      }
      for (const other of curves) {
        if (other.source === source || other.target === target) continue;
        assert.ok(
          !areCrossing(points, other.points),
          `${label} crosses ${nameOf(other.source)} to ${nameOf(other.target)}`,
        );
      }
    }
  });

  test(`showcase "${id}" survives being added and downloaded again`, () => {
    const { text, name, nodes, edges } = load(file);
    const again: WorkflowFile = buildWorkflowFile({
      name,
      nodes,
      connection: edges.map(({ source, target, sourceHandle }) => ({
        fromNodeId: source,
        toNodeId: target,
        fromOutput: sourceHandle ?? "main",
      })),
    });
    assert.equal(toWorkflowFileText(again), text);
  });
}

test("only the simulated outage depends on an echo service", () => {
  const addresses = FILES.flatMap((file) =>
    load(file).nodes.map(({ data }) => String(data.endpoint ?? "")),
  ).filter((address) => address.includes("postman-echo"));
  assert.deepEqual(addresses, ["https://postman-echo.com/status/503"]);
});
