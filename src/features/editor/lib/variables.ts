import type { Edge, Node } from "@xyflow/react";
import {
  isAiNodeType,
  JSON_OUTPUT_FIELD,
} from "@/features/executions/components/ai-node/config";
import { asRecord } from "@/features/executions/lib/record";
import { getSampleFields, readSample } from "@/features/triggers/lib/sample";
import { NodeType } from "@/generated/prisma/enums";
import { getUpstreamIds } from "./graph";
import {
  getNodeDefinition,
  isTriggerType,
  type VariableTemplate,
} from "./node-catalog";
import { getStepLabel } from "./step-name";
import { getTemplateRoots, renameTemplateVariable } from "./template-checks";

export type VariableOption = { token: string; description: string };

export type VariableGroup = {
  nodeId: string;
  label: string;
  icon: string;
  variables: VariableOption[];
};

type VariableNode = Pick<Node, "id" | "type" | "position" | "data">;

const getVariableName = (node: Pick<Node, "data">) => {
  const name = node.data?.variableName;
  return typeof name === "string" ? name : "";
};

const RECEIVED_PATHS: Partial<
  Record<string, { root: string; parts: string[] }>
> = {
  [NodeType.WEBHOOK_TRIGGER]: { root: "webhook", parts: ["body", "query"] },
  [NodeType.TYPEFORM_TRIGGER]: {
    root: "typeform",
    parts: ["answers", "hidden"],
  },
};

const JSON_ANSWER_OUTPUTS: VariableTemplate[] = [
  {
    path: JSON_OUTPUT_FIELD,
    helper: "lookup",
    argument: "field name",
    description: "One value from the answer, by name",
  },
  {
    path: JSON_OUTPUT_FIELD,
    helper: "json",
    description: "The whole answer as JSON",
  },
];

const getJsonAnswerOutputs = ({ type, data }: VariableNode) =>
  isAiNodeType(type ?? "") && data?.answerAsJson === true
    ? JSON_ANSWER_OUTPUTS
    : [];

const getReceivedVariables = (node: VariableNode): VariableOption[] => {
  const paths = RECEIVED_PATHS[node.type ?? ""];
  if (!paths) return [];
  const { root, parts } = paths;
  const received = asRecord(readSample(node.data?.sample)?.data[root]);
  return parts.flatMap((part) =>
    getSampleFields(`${root}.${part}`, received[part] || undefined).map(
      ({ token, example }) => ({ token, description: `Example: ${example}` }),
    ),
  );
};

export const getUpstreamVariables = (
  nodeId: string,
  nodes: readonly VariableNode[],
  edges: readonly Pick<Edge, "source" | "target">[],
): VariableGroup[] => {
  return [...getUpstreamIds(nodeId, edges)].flatMap((id) => {
    const node = nodes.find((candidate) => candidate.id === id);
    const definition = getNodeDefinition(node?.type);
    if (!node || !definition) return [];

    const variableName = getVariableName(node);
    const isTrigger = isTriggerType(node.type);
    if (!isTrigger && !variableName) return [];

    const received = getReceivedVariables(node);
    const outputs = [
      ...getJsonAnswerOutputs(node),
      ...(definition.describeOutputs?.(node.data) ?? definition.outputs),
    ].filter((output) => received.length === 0 || output.helper !== "lookup");
    const variables = outputs.map((output) => {
      const path = isTrigger
        ? output.path
        : [variableName, output.path].filter(Boolean).join(".");
      const expression = [
        output.helper,
        path,
        output.argument ? `"${output.argument}"` : undefined,
      ]
        .filter(Boolean)
        .join(" ");
      return { token: `{{${expression}}}`, description: output.description };
    });
    if (variables.length === 0) return [];

    return [
      {
        nodeId: id,
        label: getStepLabel(node),
        icon: definition.icon,
        variables: [...received, ...variables],
      },
    ];
  });
};

const collectStrings = (value: unknown): string[] => {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (value && typeof value === "object") {
    return Object.values(value).flatMap(collectStrings);
  }
  return [];
};

const TEMPLATE_FIELDS = [
  "endpoint",
  "headers",
  "body",
  "systemPrompt",
  "userPrompt",
  "content",
  "username",
  "rules",
  "chatId",
  "to",
  "subject",
  "replyTo",
  "fields",
  "title",
  "labels",
  "repo",
];

const getAvailableRoots = (groups: readonly VariableGroup[]) =>
  new Set(
    groups.flatMap((group) =>
      group.variables.flatMap((variable) => getTemplateRoots(variable.token)),
    ),
  );

export const getUnknownVariables = (
  text: string,
  groups: readonly VariableGroup[],
) => {
  const available = getAvailableRoots(groups);
  return getTemplateRoots(text).filter((root) => !available.has(root));
};

export const getNodeUnknownVariables = (
  node: VariableNode,
  nodes: readonly VariableNode[],
  edges: readonly Pick<Edge, "source" | "target">[],
) => {
  const templates = TEMPLATE_FIELDS.flatMap((field) =>
    collectStrings(node.data?.[field]),
  ).filter((value) => value.includes("{{"));
  if (templates.length === 0) return [];

  return getUnknownVariables(
    templates.join("\n"),
    getUpstreamVariables(node.id, nodes, edges),
  );
};

const renameIn = (value: unknown, from: string, to: string): unknown => {
  if (typeof value === "string") {
    return renameTemplateVariable(value, from, to);
  }
  if (Array.isArray(value)) {
    return value.map((entry) => renameIn(entry, from, to));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        renameIn(entry, from, to),
      ]),
    );
  }
  return value;
};

export const renameVariableInData = (
  data: Record<string, unknown>,
  from: string,
  to: string,
): Record<string, unknown> | null => {
  let changed = false;
  const next = { ...data };
  for (const field of TEMPLATE_FIELDS) {
    if (data[field] === undefined) continue;
    const renamed = renameIn(data[field], from, to);
    if (JSON.stringify(renamed) !== JSON.stringify(data[field])) {
      next[field] = renamed;
      changed = true;
    }
  }
  return changed ? next : null;
};
