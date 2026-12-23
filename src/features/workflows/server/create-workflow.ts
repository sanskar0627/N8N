import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";
import { FREE_WORKFLOW_LIMIT } from "@/config/constants";
import {
  getCredentialTypeForNode,
  isCredentialNodeType,
} from "@/features/credentials/config";
import type { Prisma } from "@/generated/prisma/client";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { hasActivePlan } from "@/lib/polar-customer";
import { getCopyName, getFreeName, getNameStem } from "../lib/workflow-name";
import { buildTemplateGraph, type WorkflowTemplate } from "../templates";
import { copyNodeData, type EdgesInput, type NodesInput } from "./graph";
import { WORKFLOW_NOT_FOUND, writeWorkflowGraph } from "./save-graph";

type Owner = Parameters<typeof hasActivePlan>[0];

export type NewWorkflow = {
  name: string;
  nodes: NodesInput;
  edges: EdgesInput;
};

export const createWorkflow = async (
  user: Owner,
  prepare: (tx: Prisma.TransactionClient) => Promise<NewWorkflow> | NewWorkflow,
) => {
  const userId = user.id;
  const existingCount = await prisma.workflow.count({ where: { userId } });
  const plan =
    existingCount < FREE_WORKFLOW_LIMIT
      ? "inactive"
      : await hasActivePlan(user);

  if (plan === "unknown") {
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "We could not check your plan right now. Try again in a moment.",
    });
  }

  return prisma.$transaction(
    async (tx) => {
      if (plan !== "active") {
        await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
        const workflowCount = await tx.workflow.count({ where: { userId } });

        if (workflowCount >= FREE_WORKFLOW_LIMIT) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: `Free plan is limited to ${FREE_WORKFLOW_LIMIT} workflows. Upgrade to create more.`,
          });
        }
      }

      const { name, nodes, edges } = await prepare(tx);
      const similar = await tx.workflow.findMany({
        where: { userId, name: { startsWith: getNameStem(name) } },
        select: { name: true },
      });
      const { id } = await tx.workflow.create({
        data: {
          userId,
          name: getFreeName(
            name,
            similar.map((workflow) => workflow.name),
          ),
        },
        select: { id: true },
      });
      const { workflow } = await writeWorkflowGraph(tx, {
        workflowId: id,
        userId,
        nodes,
        edges,
      });
      return workflow;
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
};

export const createPlaceholder = (): NodesInput => [
  {
    id: createId(),
    type: NodeType.INITIAL,
    position: { x: 0, y: 0 },
    data: {},
  },
];

const findCredentials = (
  tx: Prisma.TransactionClient,
  userId: string,
  nodes: NodesInput,
) =>
  tx.credential.findMany({
    where: {
      userId,
      type: {
        in: nodes.flatMap(({ type, data }) =>
          type && isCredentialNodeType(type)
            ? [getCredentialTypeForNode(type, data)]
            : [],
        ),
      },
    },
    select: { id: true, type: true },
  });

export const attachOnlyCredentials = async (
  tx: Prisma.TransactionClient,
  userId: string,
  nodes: NodesInput,
): Promise<NodesInput> => {
  const credentials = await findCredentials(tx, userId, nodes);

  return nodes.map((node) => {
    if (!node.type || !isCredentialNodeType(node.type)) return node;
    const type = getCredentialTypeForNode(node.type, node.data);
    const matches = credentials.filter((entry) => entry.type === type);
    return matches.length === 1
      ? { ...node, data: { ...node.data, credentialId: matches[0].id } }
      : node;
  });
};

export const prepareTemplate =
  (userId: string, template: WorkflowTemplate) =>
  async (tx: Prisma.TransactionClient): Promise<NewWorkflow> => {
    const { nodes, edges } = buildTemplateGraph(template, createId);
    return {
      name: template.name,
      edges,
      nodes: await attachOnlyCredentials(tx, userId, nodes),
    };
  };

export const prepareCopy =
  (userId: string, workflowId: string) =>
  async (tx: Prisma.TransactionClient): Promise<NewWorkflow> => {
    const original = await tx.workflow.findFirst({
      where: { id: workflowId, userId },
      select: {
        name: true,
        nodes: { select: { id: true, type: true, position: true, data: true } },
        connection: {
          select: {
            fromNodeId: true,
            toNodeId: true,
            fromOutput: true,
            toInput: true,
          },
        },
      },
    });
    if (!original) {
      throw new TRPCError({ code: "NOT_FOUND", message: WORKFLOW_NOT_FOUND });
    }

    const name = getCopyName(original.name);
    if (original.nodes.length === 0) {
      return { name, nodes: createPlaceholder(), edges: [] };
    }

    const newIds = new Map(original.nodes.map(({ id }) => [id, createId()]));
    const nodes = original.nodes.map((node) => ({
      id: newIds.get(node.id) as string,
      type: node.type,
      position: node.position as { x: number; y: number },
      data: copyNodeData(node),
    }));
    const credentials = new Set(
      (await findCredentials(tx, userId, nodes)).map(
        ({ id, type }) => `${type}:${id}`,
      ),
    );

    return {
      name,
      nodes: nodes.map((node) => {
        const { credentialId, ...data } = node.data;
        const isUsable =
          isCredentialNodeType(node.type) &&
          credentials.has(
            `${getCredentialTypeForNode(node.type, data)}:${credentialId}`,
          );
        return isUsable ? node : { ...node, data };
      }),
      edges: original.connection.map((connection) => ({
        source: newIds.get(connection.fromNodeId) as string,
        target: newIds.get(connection.toNodeId) as string,
        sourceHandle: connection.fromOutput,
        targetHandle: connection.toInput,
      })),
    };
  };
