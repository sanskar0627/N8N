import { z } from "zod";
import {
  AI_NODE_TYPES,
  isAiNodeType,
} from "@/features/executions/components/ai-node/config";
import {
  isWebhookMessageNodeType,
  WEBHOOK_MESSAGE_NODE_TYPES,
} from "@/features/executions/components/webhook-message/config";
import {
  findDuplicateVariableNames,
  variableNameSchema,
} from "@/features/executions/lib/variable-name";
import { NodeType } from "@/generated/prisma/enums";

const MAX_NODES = 500;
const MAX_EDGES = 2_000;
const MAX_NODE_DATA_LENGTH = 256 * 1024;
const MAX_GRAPH_DATA_LENGTH = 2 * 1024 * 1024;
const MAX_COORDINATE = 10_000_000;

export const idSchema = z.string().min(1).max(128);
const handleSchema = z.string().max(128).nullish();
const coordinateSchema = z.number().min(-MAX_COORDINATE).max(MAX_COORDINATE);

export const workflowNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(100, "Name is too long")
  .refine((name) => !name.includes("\0"), "Name has invalid characters");

export const nodesSchema = z
  .array(
    z.object({
      id: idSchema,
      type: z.string().nullish(),
      position: z.object({ x: coordinateSchema, y: coordinateSchema }),
      data: z.record(z.string(), z.any()).optional(),
    }),
  )
  .max(MAX_NODES, `A workflow can have up to ${MAX_NODES} nodes`);

export const edgesSchema = z
  .array(
    z.object({
      source: idSchema,
      target: idSchema,
      sourceHandle: handleSchema,
      targetHandle: handleSchema,
    }),
  )
  .max(MAX_EDGES, `A workflow can have up to ${MAX_EDGES} connections`);

export type NodesInput = z.infer<typeof nodesSchema>;
export type EdgesInput = z.infer<typeof edgesSchema>;

export const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const UNSTORABLE_JSON = /(?<!\\)(?:\\\\)*\\u(?:0000|d[89a-f][0-9a-f]{2})/;

export const findGraphProblem = (nodes: NodesInput): string | null => {
  if (nodes.length === 0) {
    return "Cannot save a workflow with no nodes";
  }

  const ids = new Set<string>();
  let totalLength = 0;

  for (const node of nodes) {
    if (!node.type || !Object.hasOwn(NodeType, node.type)) {
      return `Invalid node type "${node.type}" for node ${node.id}`;
    }

    if (ids.has(node.id)) {
      return "Two nodes share the same id. Reload the editor and try again.";
    }
    ids.add(node.id);

    const variableName = node.data?.variableName;
    if (typeof variableName === "string") {
      const result = variableNameSchema.safeParse(variableName);
      if (!result.success) {
        return result.error.issues[0]?.message ?? "Invalid variable name";
      }
    }

    const json = JSON.stringify(node.data ?? {});
    totalLength += json.length;
    if (
      json.length > MAX_NODE_DATA_LENGTH ||
      totalLength > MAX_GRAPH_DATA_LENGTH
    ) {
      return "This workflow holds too much text to save. Shorten the largest node.";
    }
    if (UNSTORABLE_JSON.test(json)) {
      return "A node contains characters that cannot be saved. Retype the pasted text.";
    }
  }

  const duplicates = findDuplicateVariableNames(nodes);
  if (duplicates.length > 0) {
    return `Variable names must be unique. Duplicates: ${duplicates.join(", ")}`;
  }

  return null;
};

export const cleanEdges = (nodes: NodesInput, edges: EdgesInput) => {
  const ids = new Set(nodes.map((node) => node.id));
  const seen = new Set<string>();

  return edges.flatMap((edge) => {
    const connection = {
      fromNodeId: edge.source,
      toNodeId: edge.target,
      fromOutput: edge.sourceHandle || "main",
      toInput: edge.targetHandle || "main",
    };
    const key = JSON.stringify(Object.values(connection));

    if (!ids.has(edge.source) || !ids.has(edge.target) || seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [connection];
  });
};

type StoredNode = { type: string; data: unknown };

const SECRET_FIELD: Partial<Record<string, string>> = {
  [NodeType.GOOGLE_FORM_TRIGGER]: "secret",
  [NodeType.STRIPE_TRIGGER]: "webhookSecret",
  ...Object.fromEntries(AI_NODE_TYPES.map((type) => [type, "apiKey"])),
  ...Object.fromEntries(
    WEBHOOK_MESSAGE_NODE_TYPES.map((type) => [type, "webhookUrl"]),
  ),
};

export const mergeStoredNodeData = (
  node: { type: string; data?: Record<string, unknown> },
  stored: StoredNode | undefined,
  protect: (secret: string) => string,
): Record<string, unknown> => {
  const data = { ...(node.data ?? {}) };
  const secretField = SECRET_FIELD[node.type];
  if (!secretField) {
    return data;
  }

  delete data[secretField];

  const previous = stored?.type === node.type ? asRecord(stored.data) : {};
  const secret = previous[secretField];
  const usesCredential =
    (isAiNodeType(node.type) || isWebhookMessageNodeType(node.type)) &&
    typeof data.credentialId === "string" &&
    data.credentialId.length > 0;

  if (typeof secret === "string" && !usesCredential) {
    data[secretField] = protect(secret);
  }

  if (
    node.type === NodeType.STRIPE_TRIGGER &&
    previous.allowedEventTypes !== undefined
  ) {
    data.allowedEventTypes = previous.allowedEventTypes;
  }

  return data;
};
