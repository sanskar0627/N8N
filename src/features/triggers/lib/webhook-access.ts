import { randomBytes } from "node:crypto";
import { readNodeSecretSafe } from "@/features/credentials/lib/node-secret";
import { asRecord } from "@/features/executions/lib/record";
import type { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";

export const createTriggerSecret = () => randomBytes(24).toString("base64url");

export const findTriggerNode = async (
  type: NodeType,
  nodeId: string,
  workflowId?: string,
) => {
  if (nodeId.length > 128 || nodeId.includes("\0")) return null;
  const node = await prisma.node.findFirst({
    where: { id: nodeId, type, ...(workflowId ? { workflowId } : {}) },
    select: { workflowId: true, data: true },
  });
  if (!node) return null;

  const data = asRecord(node.data);
  const secret = readNodeSecretSafe(data.secret);
  return secret ? { workflowId: node.workflowId, data, secret } : null;
};
