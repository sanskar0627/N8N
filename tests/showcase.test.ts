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
import { readSetData } from "../src/features/executions/components/set-data/config";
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
import { assertTidyLayout } from "./layout-checks";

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
    assertTidyLayout(load(file));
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

const BROKEN_WORDING =
  /[^\S\n]{2,}|^[ ,]|, *$|:(?![\s\S])|\(\)|\b(?:of|is|about|above|for|from|Magnitude)\s*(?:$|[,.:]|m\b|rupees)|(?:^|\s)[°%]/m;

test("showcase reports read well when services give no values", () => {
  const answers = [
    { ok: false, httpResponse: { data: null } },
    { ok: true, httpResponse: { data: {} } },
    { ok: true, httpResponse: { data: [] } },
  ];
  for (const file of FILES) {
    const { nodes } = load(file);
    const requests = nodes.filter(({ type }) => type === NodeType.HTTP_REQUEST);
    const checks = nodes.filter(({ type }) => type === NodeType.CONDITION);
    const reports = nodes
      .filter(({ type }) => type === NodeType.SET_DATA)
      .flatMap(({ data }) => {
        const { mode, content, fields } = readSetData(data);
        return mode === "text" ? [content] : fields.map(({ value }) => value);
      })
      .filter((text) => !text.includes("geminiResponse"));

    for (const answer of answers) {
      for (let bits = 0; bits < 2 ** checks.length; bits++) {
        const context = Object.fromEntries([
          ...requests.map(({ data }) => [data.variableName, answer]),
          ...checks.map(({ data }, index) => [
            data.variableName,
            { result: Boolean(bits & (1 << index)) },
          ]),
        ]);
        for (const report of reports) {
          const text = resolveTemplate(report, context).trimEnd();
          if (/^\{\{#if [^{}]*\.url\}\}/.test(report)) continue;
          assert.notEqual(text, "", report);
          assert.doesNotMatch(text, BROKEN_WORDING, `${file}: ${report}`);
        }
      }
    }
  }
});
