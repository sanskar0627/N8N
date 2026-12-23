import assert from "node:assert/strict";
import test from "node:test";
import type { ZodType } from "zod";
import { isCredentialNodeType } from "../src/features/credentials/config";
import { SOURCE_HANDLE } from "../src/features/editor/lib/graph";
import {
  getNodeDefinition,
  getSetupProblem,
  isTriggerType,
} from "../src/features/editor/lib/node-catalog";
import { getNodeHints } from "../src/features/editor/lib/node-hints";
import { getSetupTasks } from "../src/features/editor/lib/setup-guide";
import { getStepName } from "../src/features/editor/lib/step-name";
import { getUpstreamVariables } from "../src/features/editor/lib/variables";
import { isAiNodeType } from "../src/features/executions/components/ai-node/config";
import { aiNodeFormSchema } from "../src/features/executions/components/ai-node/schema";
import { airtableFormSchema } from "../src/features/executions/components/airtable/schema";
import { conditionFormSchema } from "../src/features/executions/components/condition/schema";
import { emailFormSchema } from "../src/features/executions/components/email/schema";
import { githubIssueFormSchema } from "../src/features/executions/components/github-issue/schema";
import { httpRequestFormSchema } from "../src/features/executions/components/http-request/schema";
import { notionFormSchema } from "../src/features/executions/components/notion/schema";
import { setDataFormSchema } from "../src/features/executions/components/set-data/schema";
import { telegramFormSchema } from "../src/features/executions/components/telegram/schema";
import { waitFormSchema } from "../src/features/executions/components/wait/schema";
import { isWebhookMessageNodeType } from "../src/features/executions/components/webhook-message/config";
import { webhookMessageFormSchema } from "../src/features/executions/components/webhook-message/schema";
import { getBranch } from "../src/features/executions/lib/branches";
import { resolveTemplate } from "../src/features/executions/lib/template";
import { extractTemplateVariables } from "../src/features/executions/lib/template-variables";
import { buildExecutionPlan } from "../src/features/executions/lib/workflow-plan";
import {
  cleanEdges,
  edgesSchema,
  findGraphProblem,
  nodesSchema,
  workflowNameSchema,
} from "../src/features/workflows/server/graph";
import {
  buildTemplateGraph,
  getTemplateNeeds,
  WORKFLOW_TEMPLATES,
} from "../src/features/workflows/templates";
import { NodeType } from "../src/generated/prisma/enums";
import { assertTidyLayout } from "./layout-checks";

const PERSONAL_SETUP = [
  "Add a credential",
  "Add who to send it to",
  "Choose a chat",
  "Choose a repository",
  "Choose a database",
  "Choose a table",
];

const withCredentials = <
  T extends { type: string; data: Record<string, unknown> },
>(
  nodes: T[],
) =>
  nodes.map((node) =>
    isCredentialNodeType(node.type)
      ? {
          ...node,
          data: {
            ...node.data,
            credentialId: "credential",
            ...(node.data.to === "" ? { to: "me@test.dev" } : {}),
            ...(node.data.chatId === "" ? { chatId: "42" } : {}),
            ...(node.data.repo === "" ? { repo: "octo/shop" } : {}),
            ...(node.data.dataSourceId === "" ? { dataSourceId: "d" } : {}),
            ...(node.data.baseId === ""
              ? { baseId: "app12345678", tableId: "tbl12345678" }
              : {}),
          },
        }
      : node,
  );

const OTHER_SCHEMAS: Partial<Record<NodeType, ZodType>> = {
  [NodeType.HTTP_REQUEST]: httpRequestFormSchema,
  [NodeType.CONDITION]: conditionFormSchema,
  [NodeType.TELEGRAM]: telegramFormSchema,
  [NodeType.EMAIL]: emailFormSchema,
  [NodeType.GITHUB_ISSUE]: githubIssueFormSchema,
  [NodeType.NOTION]: notionFormSchema,
  [NodeType.AIRTABLE]: airtableFormSchema,
  [NodeType.SET_DATA]: setDataFormSchema,
  [NodeType.WAIT]: waitFormSchema,
};

const build = (template: (typeof WORKFLOW_TEMPLATES)[number]) => {
  let count = 0;
  return buildTemplateGraph(template, () => `n${count++}`);
};

const pathsOffered = (template: (typeof WORKFLOW_TEMPLATES)[number]) => {
  const { nodes, edges } = build(template);
  return nodes.map((node) => ({
    node,
    offered: getUpstreamVariables(node.id, nodes, edges).flatMap((group) =>
      group.variables.flatMap(({ token }) =>
        extractTemplateVariables({ token }),
      ),
    ),
  }));
};

test("templates have unique ids and names that can be saved", () => {
  for (const field of ["id", "name"] as const) {
    const values = WORKFLOW_TEMPLATES.map((template) => template[field]);
    assert.equal(new Set(values).size, values.length);
  }
  for (const { name, benefit } of WORKFLOW_TEMPLATES) {
    assert.ok(workflowNameSchema.safeParse(name).success);
    assert.ok(benefit.length > 0 && benefit.length <= 70, benefit);
  }
});

test("at least eight templates run without any setup", () => {
  const ready = WORKFLOW_TEMPLATES.filter(
    (template) => getSetupTasks(build(template).nodes).length === 0,
  );
  assert.ok(ready.length >= 8);
  for (const template of ready) {
    assert.deepEqual(getTemplateNeeds(template), []);
    assert.equal(template.steps[0].type, NodeType.MANUAL_TRIGGER);
  }
});

for (const template of WORKFLOW_TEMPLATES) {
  test(`template "${template.id}" is complete`, () => {
    const { nodes, edges } = build(template);

    assert.ok(nodesSchema.safeParse(nodes).success);
    assert.ok(edgesSchema.safeParse(edges).success);
    assert.equal(findGraphProblem(nodes), null);
    assert.equal(cleanEdges(nodes, edges).length, edges.length);

    for (const node of nodes) {
      assert.ok(getNodeDefinition(node.type), `unknown type ${node.type}`);
      const problem = getSetupProblem(node.type, node.data);
      assert.ok(
        problem === null || PERSONAL_SETUP.includes(problem),
        `${node.type}: ${problem}`,
      );
    }

    const typeById = new Map(nodes.map(({ id, type }) => [id, type]));
    for (const { source, sourceHandle } of edges) {
      assert.equal(
        getBranch(typeById.get(source), sourceHandle) ?? SOURCE_HANDLE,
        sourceHandle,
      );
    }

    const triggers = nodes.filter((node) => isTriggerType(node.type));
    assert.equal(triggers.length, 1);
    const plan = buildExecutionPlan(
      nodes,
      edges.map(({ source, target }) => ({
        fromNodeId: source,
        toNodeId: target,
      })),
      triggers[0].id,
    );
    assert.equal(plan.length, nodes.length);
    assert.deepEqual(getNodeHints(withCredentials(nodes), edges), {});

    const names = nodes.map(getStepName);
    assert.ok(names.every(Boolean), "every step has a name");
    assert.equal(new Set(names).size, names.length);
    assertTidyLayout({ nodes, edges });
  });

  test(`template "${template.id}" passes its own step forms`, () => {
    for (const { type, data } of withCredentials(build(template).nodes)) {
      const schema = isAiNodeType(type)
        ? aiNodeFormSchema
        : isWebhookMessageNodeType(type)
          ? webhookMessageFormSchema(type)
          : OTHER_SCHEMAS[type];
      const result = schema?.safeParse(data);
      assert.ok(result?.success ?? true, `${type}: ${result?.error}`);
    }
  });

  test(`template "${template.id}" only uses data from earlier steps`, () => {
    for (const { node, offered } of pathsOffered(template)) {
      for (const path of extractTemplateVariables(node.data)) {
        assert.ok(
          offered.some(
            (known) => path === known || path.startsWith(`${known}.`),
          ),
          `${node.type} uses ${path}`,
        );
      }
    }
  });
}

test("form answers are listed one by one in the Discord template", () => {
  const template = WORKFLOW_TEMPLATES.find(
    ({ id }) => id === "form-to-discord",
  );
  const content = template?.steps.at(-1)?.data.content as string;

  assert.equal(
    resolveTemplate(content, {
      googleForm: {
        formTitle: "Sign up",
        responses: { Name: "Ann", City: "Pune" },
      },
    }),
    "New answer to Sign up\n**Name**\nAnn\n**City**\nPune\n",
  );
});

test("the setup guide lists what is left, from left to right", () => {
  const template = WORKFLOW_TEMPLATES.find(({ id }) => id === "form-reply");
  assert.ok(template);
  const { nodes } = build(template);
  assert.deepEqual(
    getSetupTasks([...nodes].reverse()).map(({ type, action }) => [
      type,
      action,
    ]),
    [
      [NodeType.GOOGLE_FORM_TRIGGER, "Connect your form"],
      [NodeType.GEMINI, "Add a credential"],
      [NodeType.SLACK, "Add a credential"],
    ],
  );
  const done = withCredentials(nodes).map((node) => ({
    ...node,
    data: { ...node.data, hasStoredSecret: true },
  }));
  assert.deepEqual(getSetupTasks(done), []);
});

test("a template must say which way it leaves a condition", () => {
  const start = { id: "a", type: NodeType.CONDITION, data: {} };
  const next = { id: "b", type: NodeType.SLACK, data: {} };
  const attempt = (
    type: NodeType,
    after?: Array<string | { step: string; branch: "yes" | "no" }>,
  ) =>
    build({
      id: "x",
      name: "x",
      benefit: "x",
      steps: [
        { ...start, type },
        { ...next, after },
      ],
    });

  assert.throws(() => attempt(NodeType.CONDITION), /Yes or No/);
  const after = [{ step: "a", branch: "no" as const }];
  assert.throws(() => attempt(NodeType.GEMINI, after), /only there/);
  assert.equal(attempt(NodeType.CONDITION, after).edges[0].sourceHandle, "no");
});
