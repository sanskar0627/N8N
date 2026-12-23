import { TRPCError } from "@trpc/server";
import type { Prisma } from "@/generated/prisma/client";

export const WORKFLOW_NOT_FOUND = "Workflow not found";

export const lockWorkflow = async (
  tx: Prisma.TransactionClient,
  workflowId: string,
  userId: string,
) => {
  const rows = await tx.$queryRaw<unknown[]>`
    SELECT "id" FROM "Workflow"
    WHERE "id" = ${workflowId} AND "userId" = ${userId}
    FOR NO KEY UPDATE
  `;

  if (rows.length === 0) {
    throw new TRPCError({ code: "NOT_FOUND", message: WORKFLOW_NOT_FOUND });
  }
};
