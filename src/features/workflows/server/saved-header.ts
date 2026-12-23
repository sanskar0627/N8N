import { TRPCError } from "@trpc/server";
import { persistNodeSecret } from "@/features/credentials/lib/node-secret";
import {
  SAVED_HEADER_NAME,
  SAVED_HEADER_VALUE,
} from "@/features/executions/components/http-request/saved-header";
import type { Prisma } from "@/generated/prisma/client";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { asRecord } from "./graph";
import { lockWorkflow } from "./lock-workflow";

export type StepRef = { workflowId: string; nodeId: string; userId: string };

const changeStep = (
  { workflowId, nodeId, userId }: StepRef,
  change: (data: Record<string, unknown>) => Record<string, unknown>,
) =>
  prisma.$transaction(async (tx) => {
    await lockWorkflow(tx, workflowId, userId);
    const node = await tx.node.findFirst({
      where: { id: nodeId, workflowId, type: NodeType.HTTP_REQUEST },
      select: { data: true },
    });
    if (!node) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Save the workflow first, then add the key.",
      });
    }
    await tx.node.update({
      where: { id: nodeId },
      data: { data: change(asRecord(node.data)) as Prisma.InputJsonObject },
    });
  });

export const saveRequestHeader = async (
  step: StepRef,
  { name, value }: { name: string; value: string },
) => {
  const secret = persistNodeSecret(value);
  await changeStep(step, (data) => ({
    ...data,
    [SAVED_HEADER_NAME]: name,
    [SAVED_HEADER_VALUE]: secret,
  }));
  return { name };
};

export const removeRequestHeader = async (step: StepRef) => {
  await changeStep(step, (data) => {
    const {
      [SAVED_HEADER_NAME]: _name,
      [SAVED_HEADER_VALUE]: _value,
      ...rest
    } = data;
    return rest;
  });
  return { name: null };
};
