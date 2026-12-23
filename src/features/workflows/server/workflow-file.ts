import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { SOURCE_HANDLE, TARGET_HANDLE } from "@/features/editor/lib/graph";
import {
  getNodeDefinition,
  isTriggerType,
} from "@/features/editor/lib/node-definitions";
import { getStepName, MAX_STEP_NAME } from "@/features/editor/lib/step-name";
import {
  BRANCHES,
  getBranch,
  hasBranches,
} from "@/features/executions/lib/branches";
import { MAX_STEP_FIELDS } from "@/features/executions/lib/step-fields";
import { WorkflowValidationError } from "@/features/executions/lib/workflow-error";
import { scheduleInputSchema } from "@/features/triggers/components/schedule-trigger/schema";
import { isTooDeep } from "@/features/triggers/components/webhook-trigger/request";
import { isTimedTrigger } from "@/features/triggers/lib/timed-triggers";
import type { Prisma } from "@/generated/prisma/client";
import { NodeType } from "@/generated/prisma/enums";
import { topologicalSort } from "@/inngest/utils";
import prisma from "@/lib/db";
import {
  getFileSizeProblem,
  WORKFLOW_BUNDLE_FORMAT,
  WORKFLOW_FILE_FORMAT,
  WORKFLOW_FILE_VERSION,
  type WorkflowBundle,
  type WorkflowFile,
} from "../lib/workflow-file";
import { attachOnlyCredentials, type NewWorkflow } from "./create-workflow";
import {
  asRecord,
  copyNodeData,
  idSchema,
  MAX_EDGES,
  MAX_NODES,
  nodesSchema,
  workflowNameSchema,
} from "./graph";
import { WORKFLOW_NOT_FOUND } from "./save-graph";

const NOT_A_WORKFLOW =
  'This isn\'t an M9M workflow file. Use "Download" on a workflow to make one.';
const DAMAGED = "This file is damaged or was changed by hand.";

const refuse = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

const textField = z.string().optional();

const stepDataSchema = z.looseObject({
  variableName: textField,
  stepName: z.string().max(MAX_STEP_NAME).optional(),
  endpoint: textField,
  method: textField,
  body: textField,
  provider: textField,
  model: textField,
  systemPrompt: textField,
  userPrompt: textField,
  content: textField,
  username: textField,
  chatId: textField,
  to: textField,
  from: textField,
  replyTo: textField,
  subject: textField,
  match: textField,
  mode: textField,
  title: textField,
  labels: textField,
  repo: textField,
  dataSourceId: textField,
  databaseName: textField,
  baseId: textField,
  tableId: textField,
  tableName: textField,
  seconds: z.number().optional(),
  fields: z
    .array(z.looseObject({ name: z.string(), value: z.string() }))
    .max(MAX_STEP_FIELDS)
    .optional(),
  matchCase: z.boolean().optional(),
  keepGoing: z.boolean().optional(),
  timeoutSeconds: z.number().optional(),
  hidePreview: z.boolean().optional(),
  temperature: z.number().optional(),
  maxOutputTokens: z.number().optional(),
  answerAsJson: z.boolean().optional(),
  headers: z
    .array(z.object({ key: z.string(), value: z.string() }))
    .max(200)
    .optional(),
  rules: z
    .array(
      z.object({
        value: z.string(),
        operator: z.string(),
        compare: z.string(),
      }),
    )
    .optional(),
  allowedEventTypes: z.array(z.string()).max(500).optional(),
  feedUrl: textField,
});

const fileSchema = z.object({
  name: workflowNameSchema,
  steps: z
    .array(
      z.object({
        id: idSchema,
        type: z.string().max(64),
        position: nodesSchema.element.shape.position,
        data: z.record(z.string(), z.unknown()).default({}),
      }),
    )
    .min(1, "This file has no steps in it.")
    .max(MAX_NODES, `A workflow can have up to ${MAX_NODES} steps`),
  connections: z
    .array(
      z.object({
        from: idSchema,
        to: idSchema,
        branch: z.enum(BRANCHES).optional(),
      }),
    )
    .max(MAX_EDGES, `A workflow can have up to ${MAX_EDGES} connections`)
    .default([]),
});

type FileStep = z.infer<typeof fileSchema>["steps"][number];

const describeStep = ({ type, data }: FileStep) => {
  const stepName = getStepName({ data });
  if (stepName) return `"${stepName}" step`;
  const label = getNodeDefinition(type)?.label ?? type;
  const { variableName } = data;
  return typeof variableName === "string" && variableName
    ? `${label} step "${variableName.slice(0, 60)}"`
    : `${label} step`;
};

const parseFile = (text: string) => {
  const sizeProblem = getFileSizeProblem(Buffer.byteLength(text));
  if (sizeProblem) throw refuse(sizeProblem);

  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw refuse(
      "This file can't be read. Choose a .json file downloaded from M9M.",
    );
  }

  const { format, version } = asRecord(value);
  if (format !== WORKFLOW_FILE_FORMAT) throw refuse(NOT_A_WORKFLOW);
  if (typeof version === "number" && version > WORKFLOW_FILE_VERSION) {
    throw refuse(
      "This file was made with a newer version of M9M, so it can't be opened here.",
    );
  }
  if (version !== WORKFLOW_FILE_VERSION || isTooDeep(value)) {
    throw refuse(DAMAGED);
  }

  const result = fileSchema.safeParse(value);
  if (!result.success) {
    const [issue] = result.error.issues;
    throw refuse(
      issue.path.length > 1 || issue.code === "invalid_type"
        ? `${DAMAGED} Look at "${issue.path.join(".")}".`
        : issue.message,
    );
  }
  return result.data;
};

const readStepData = (step: FileStep): Record<string, unknown> => {
  const problem = stepDataSchema.safeParse(step.data).error?.issues[0];
  if (problem) {
    throw refuse(
      `The ${describeStep(step)} has a setting that can't be read: ${problem.path.join(".")}.`,
    );
  }

  const { credentialId: _credentialId, ...data } = copyNodeData(step);
  if (!isTimedTrigger(step.type)) return data;

  const { schedule, ...rest } = data;
  const known = scheduleInputSchema.safeParse(schedule).data;
  return known ? { ...rest, schedule: { ...known, active: false } } : rest;
};

const findConnectionProblem = ({
  steps,
  connections,
}: z.infer<typeof fileSchema>): string | null => {
  const stepById = new Map(steps.map((step) => [step.id, step]));
  for (const { from, to, branch } of connections) {
    const [source, target] = [stepById.get(from), stepById.get(to)];
    if (!source || !target) {
      return `A connection leads to "${source ? to : from}", but that step isn't in the file.`;
    }
    if (isTriggerType(target.type)) {
      return `Nothing can lead into a trigger, but "${from}" leads into "${to}".`;
    }
    if (hasBranches(source.type) !== (branch !== undefined)) {
      return hasBranches(source.type)
        ? `The connection from "${from}" to "${to}" must say if it is for yes or no.`
        : `"${from}" isn't a condition, so its connection can't be for yes or no.`;
    }
  }

  try {
    topologicalSort(
      steps,
      connections.map(({ from, to }) => ({ fromNodeId: from, toNodeId: to })),
    );
    return null;
  } catch (error) {
    if (error instanceof WorkflowValidationError) return error.message;
    throw error;
  }
};

export const readWorkflowFile = (text: string): NewWorkflow => {
  const file = parseFile(text);

  const ids = new Map<string, string>();
  for (const step of file.steps) {
    if (!getNodeDefinition(step.type)) {
      throw refuse(
        `This file uses a step this app doesn't have: "${step.type}".`,
      );
    }
    if (ids.has(step.id)) {
      throw refuse(`${DAMAGED} Two steps are called "${step.id}".`);
    }
    ids.set(step.id, createId());
  }

  const problem = findConnectionProblem(file);
  if (problem) throw refuse(problem);

  return {
    name: file.name,
    nodes: file.steps.map((step) => ({
      id: ids.get(step.id) as string,
      type: step.type,
      position: step.position,
      data: readStepData(step),
    })),
    edges: file.connections.map(({ from, to, branch }) => ({
      source: ids.get(from) as string,
      target: ids.get(to) as string,
      sourceHandle: branch ?? SOURCE_HANDLE,
      targetHandle: TARGET_HANDLE,
    })),
  };
};

export const prepareImport = (userId: string, text: string) => {
  const workflow = readWorkflowFile(text);
  return async (tx: Prisma.TransactionClient): Promise<NewWorkflow> => ({
    ...workflow,
    nodes: await attachOnlyCredentials(tx, userId, workflow.nodes),
  });
};

type StoredWorkflow = {
  name: string;
  nodes: Array<{ id: string; type: string; position: unknown; data: unknown }>;
  connection: Array<{
    fromNodeId: string;
    toNodeId: string;
    fromOutput: string;
  }>;
};

const exportStepData = (node: { type: string; data: unknown }) => {
  const { credentialId: _credentialId, ...data } = copyNodeData(node);
  if (!isTimedTrigger(node.type)) return data;

  const {
    activatedAt: _activatedAt,
    activeSince: _activeSince,
    ...schedule
  } = asRecord(data.schedule);
  return data.schedule ? { ...data, schedule } : data;
};

const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, child]) => [key, sortKeys(child)]),
  );
};

const getReadableId = (type: string, data: Record<string, unknown>) =>
  typeof data.variableName === "string" && data.variableName
    ? data.variableName.slice(0, 100)
    : type.toLowerCase().replaceAll("_", "-");

export const buildWorkflowFile = ({
  name,
  nodes,
  connection,
}: StoredWorkflow): WorkflowFile => {
  const newIds = new Map<string, string>();
  const taken = new Set<string>();

  const steps = nodes
    .filter(({ type }) => type !== NodeType.INITIAL)
    .map((node) => {
      const { x, y } = node.position as { x: number; y: number };
      const data = sortKeys(exportStepData(node)) as Record<string, unknown>;
      return { ...node, position: { x, y }, data };
    })
    .sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y)
    .map(({ id, type, position, data }) => {
      const base = getReadableId(type, data);
      let newId = base;
      for (let suffix = 2; taken.has(newId); suffix++) {
        newId = `${base}-${suffix}`;
      }
      taken.add(newId);
      newIds.set(id, newId);
      return { id: newId, type, position, data };
    });
  if (steps.length === 0) {
    throw refuse("There is nothing to download yet. Add a step first.");
  }

  const typeById = new Map(nodes.map(({ id, type }) => [id, type]));
  const order = new Map(steps.map(({ id }, index) => [id, index]));
  const connections = connection
    .flatMap(({ fromNodeId, toNodeId, fromOutput }) => {
      const [from, to] = [newIds.get(fromNodeId), newIds.get(toNodeId)];
      if (!from || !to) return [];
      const branch = getBranch(typeById.get(fromNodeId), fromOutput);
      return [{ from, to, ...(branch ? { branch } : {}) }];
    })
    .sort(
      (a, b) =>
        (order.get(a.from) ?? 0) - (order.get(b.from) ?? 0) ||
        (order.get(a.to) ?? 0) - (order.get(b.to) ?? 0),
    );

  return {
    format: WORKFLOW_FILE_FORMAT,
    version: WORKFLOW_FILE_VERSION,
    name,
    steps,
    connections,
  };
};

const exportSelect = {
  name: true,
  nodes: { select: { id: true, type: true, position: true, data: true } },
  connection: {
    select: { fromNodeId: true, toNodeId: true, fromOutput: true },
  },
} as const;

export const exportAllWorkflows = async (
  userId: string,
): Promise<WorkflowBundle> => {
  const workflows = await prisma.workflow.findMany({
    where: { userId, nodes: { some: { type: { not: NodeType.INITIAL } } } },
    orderBy: { createdAt: "asc" },
    select: exportSelect,
  });
  if (workflows.length === 0) {
    throw refuse("There is nothing to download yet. Build a workflow first.");
  }
  return {
    format: WORKFLOW_BUNDLE_FORMAT,
    version: WORKFLOW_FILE_VERSION,
    workflows: workflows.map(buildWorkflowFile),
  };
};

export const exportWorkflow = async (userId: string, workflowId: string) => {
  const workflow = await prisma.workflow.findFirst({
    where: { id: workflowId, userId },
    select: exportSelect,
  });
  if (!workflow) {
    throw new TRPCError({ code: "NOT_FOUND", message: WORKFLOW_NOT_FOUND });
  }
  return buildWorkflowFile(workflow);
};
