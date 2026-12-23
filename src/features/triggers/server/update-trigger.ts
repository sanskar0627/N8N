import { TRPCError } from "@trpc/server";
import { asRecord } from "@/features/executions/lib/record";
import { lockWorkflow } from "@/features/workflows/server/lock-workflow";
import type { Prisma } from "@/generated/prisma/client";
import type { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";

export type NodeRef = {
  workflowId: string;
  nodeId: string;
  userId: string;
  types: NodeType[];
};

export const updateTrigger = <T extends Record<string, unknown>>(
  { workflowId, nodeId, userId, types }: NodeRef,
  getChanges: (data: Record<string, unknown>) => { changes: T } | null,
  afterUpdate?: (tx: Prisma.TransactionClient) => Promise<void>,
) =>
  prisma.$transaction(async (tx) => {
    await lockWorkflow(tx, workflowId, userId);
    const node = await tx.node.findFirst({
      where: { id: nodeId, workflowId, type: { in: types } },
      select: { data: true },
    });
    if (!node) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Save the workflow first, then set up this trigger.",
      });
    }

    const data = asRecord(node.data);
    const update = getChanges(data);
    if (!update) return data;

    const next = JSON.parse(JSON.stringify({ ...data, ...update.changes }));
    await tx.node.update({ where: { id: nodeId }, data: { data: next } });
    await afterUpdate?.(tx);
    return next as Record<string, unknown>;
  });
