import { z } from "zod";
import {
  isServiceNodeType,
  SERVICE_NODE_SECRET_FIELDS,
} from "@/features/credentials/config";
import {
  MAX_STEP_NAME,
  STEP_NAME_FIELD,
} from "@/features/editor/lib/step-name";
import {
  AI_NODE_TYPES,
  canUseStoredKey,
  isAiNodeType,
  resolveAiProvider,
} from "@/features/executions/components/ai-node/config";
import {
  keepSavedHeaderName,
  SAVED_HEADER_VALUE,
} from "@/features/executions/components/http-request/saved-header";
import {
  isWebhookMessageNodeType,
  WEBHOOK_MESSAGE_NODE_TYPES,
} from "@/features/executions/components/webhook-message/config";
import { getBranch } from "@/features/executions/lib/branches";
import { redactSecretsInText } from "@/features/executions/lib/redact-execution-output";
import {
  findDuplicateVariableNames,
  variableNameSchema,
} from "@/features/executions/lib/variable-name";
import {
  copyTriggerData,
  INTERNAL_FIELDS,
  mergeTriggerData,
} from "@/features/triggers/lib/server-fields";
import { STORED_SECRET_FLAG } from "@/features/workflows/lib/stored-secret";
import { NodeType } from "@/generated/prisma/enums";

export const MAX_NODES = 500;
export const MAX_EDGES = 2_000;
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
  .max(MAX_NODES, `A workflow can have up to ${MAX_NODES} steps`);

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
    return "Add a step before saving";
  }

  const ids = new Set<string>();
  let totalLength = 0;

  for (const node of nodes) {
    if (!node.type || !Object.hasOwn(NodeType, node.type)) {
      return `"${node.type}" is not a step this app knows. Reload the page and try again.`;
    }

    if (ids.has(node.id)) {
      return "Two steps got mixed up. Reload the page and try again.";
    }
    ids.add(node.id);

    const stepName = node.data?.[STEP_NAME_FIELD];
    if (
      stepName !== undefined &&
      (typeof stepName !== "string" || stepName.length > MAX_STEP_NAME)
    ) {
      return `A step name can have up to ${MAX_STEP_NAME} characters. Shorten it and try again.`;
    }
    if (isAiNodeType(node.type) && !resolveAiProvider(node.type, node.data)) {
      return "An AI step is connected through a service it can't use. Open the step and choose another one.";
    }

    const variableName = node.data?.variableName;
    if (typeof variableName === "string") {
      const result = variableNameSchema.safeParse(variableName);
      if (!result.success) {
        const problem = result.error.issues[0]?.message;
        return variableName
          ? `Rename "${variableName}": ${problem}`
          : (problem ?? "Variable name is required");
      }
    }

    const json = JSON.stringify(node.data ?? {});
    totalLength += json.length;
    if (
      json.length > MAX_NODE_DATA_LENGTH ||
      totalLength > MAX_GRAPH_DATA_LENGTH
    ) {
      return "This workflow holds too much text to save. Shorten the longest step.";
    }
    if (UNSTORABLE_JSON.test(json)) {
      return "A step contains characters that cannot be saved. Retype the pasted text.";
    }
  }

  const duplicates = findDuplicateVariableNames(nodes);
  if (duplicates.length > 0) {
    return `Each step needs its own variable name. Used twice: ${duplicates.join(", ")}`;
  }

  return null;
};

export const cleanEdges = (nodes: NodesInput, edges: EdgesInput) => {
  const types = new Map(nodes.map((node) => [node.id, node.type]));
  const seen = new Set<string>();

  return edges.flatMap((edge) => {
    const connection = {
      fromNodeId: edge.source,
      toNodeId: edge.target,
      fromOutput:
        getBranch(types.get(edge.source), edge.sourceHandle) ??
        (edge.sourceHandle || "main"),
      toInput: edge.targetHandle || "main",
    };
    const key = JSON.stringify(Object.values(connection));

    if (!types.has(edge.source) || !types.has(edge.target) || seen.has(key)) {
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
  [NodeType.WEBHOOK_TRIGGER]: "secret",
  [NodeType.GITHUB_TRIGGER]: "secret",
  [NodeType.GITLAB_TRIGGER]: "secret",
  [NodeType.SHOPIFY_TRIGGER]: "secret",
  [NodeType.TYPEFORM_TRIGGER]: "secret",
  [NodeType.TELEGRAM_TRIGGER]: "secret",
  [NodeType.HTTP_REQUEST]: SAVED_HEADER_VALUE,
  ...Object.fromEntries(AI_NODE_TYPES.map((type) => [type, "apiKey"])),
  ...Object.fromEntries(
    WEBHOOK_MESSAGE_NODE_TYPES.map((type) => [type, "webhookUrl"]),
  ),
  ...SERVICE_NODE_SECRET_FIELDS,
};

export const toClientNodeData = ({ type, data }: StoredNode) => {
  const visible = { ...asRecord(data) };
  delete visible[STORED_SECRET_FLAG];
  for (const field of INTERNAL_FIELDS) delete visible[field];
  const secretField = SECRET_FIELD[type];
  if (!secretField) return visible;

  const secret = visible[secretField];
  delete visible[secretField];
  return typeof secret === "string" && secret
    ? { ...visible, [STORED_SECRET_FLAG]: true }
    : visible;
};

const SECRET_HEADER =
  /auth|cookie|password|secret|token|(?:api|access|private)[-_]?key|^key$/i;

const isTemplateOnly = (value: string) =>
  value.replace(/\{\{[^{}]*\}\}/g, "").trim() === "";

const copyHeader = (header: unknown) => {
  const { key, value } = asRecord(header);
  if (typeof key !== "string" || typeof value !== "string") return header;
  const isSecret =
    (SECRET_HEADER.test(key) && !isTemplateOnly(value)) ||
    redactSecretsInText(value) !== value;
  return isSecret ? { key, value: "" } : header;
};

const SECRET_QUERY =
  /([?&][^=&#?]{0,200}(?:key|token|secret|password|signature|auth|sig)=)([^&#{]+)/gi;
const URL_LOGIN = /^(\s*https?:\/\/)[^/?#@{}]*@/i;
const SECRET_JSON_TEXT =
  /("[^"\\]{0,100}(?:password|passwd|secret|token|(?:api|access|private)[-_]?key)"\s{0,20}:\s{0,20}")[^"\\{]+(?=")/gi;

const copyValue = (value: unknown): unknown => {
  if (typeof value === "string") return redactSecretsInText(value);
  if (Array.isArray(value)) return value.map(copyValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, copyValue(child)]),
    );
  }
  return value;
};

export const copyNodeData = (node: StoredNode): Record<string, unknown> => {
  const visible = toClientNodeData(node);
  delete visible[STORED_SECRET_FLAG];
  const { headers, ...rest } = copyTriggerData(node.type, visible);
  const copy = copyValue(rest) as Record<string, unknown>;

  if (typeof copy.body === "string") {
    copy.body = copy.body.replace(SECRET_JSON_TEXT, "$1");
  }
  if (Array.isArray(headers)) copy.headers = headers.map(copyHeader);
  for (const field of ["endpoint", "feedUrl"]) {
    const address = rest[field];
    if (typeof address !== "string") continue;
    copy[field] =
      redactSecretsInText(address) === address
        ? address.replace(SECRET_QUERY, "$1").replace(URL_LOGIN, "$1")
        : "";
  }
  return copy;
};

export const mergeStoredNodeData = (
  node: { type: string; data?: Record<string, unknown> },
  stored: StoredNode | undefined,
  protect: (secret: string) => string,
): Record<string, unknown> => {
  const data = mergeTriggerData(
    node.type,
    node.data ?? {},
    stored?.type === node.type ? asRecord(stored.data) : null,
  );
  delete data[STORED_SECRET_FLAG];
  const secretField = SECRET_FIELD[node.type];
  if (!secretField) {
    return data;
  }

  delete data[secretField];

  const previous = stored?.type === node.type ? asRecord(stored.data) : {};
  const secret = previous[secretField];
  const usesCredential =
    (isAiNodeType(node.type) ||
      isWebhookMessageNodeType(node.type) ||
      isServiceNodeType(node.type)) &&
    typeof data.credentialId === "string" &&
    data.credentialId.length > 0;

  if (
    typeof secret === "string" &&
    !usesCredential &&
    canUseStoredKey(node.type, data)
  ) {
    data[secretField] = protect(secret);
  }

  if (node.type === NodeType.HTTP_REQUEST) {
    keepSavedHeaderName(data, stored?.type === node.type ? previous : null);
  }

  if (
    node.type === NodeType.STRIPE_TRIGGER &&
    previous.allowedEventTypes !== undefined
  ) {
    data.allowedEventTypes = previous.allowedEventTypes;
  }

  return data;
};
