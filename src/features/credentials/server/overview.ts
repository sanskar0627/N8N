import prisma from "@/lib/db";
import type { SavedCredential } from "../types";

export const MAX_LISTED_CREDENTIALS = 500;

export const credentialPublicSelect = {
  id: true,
  name: true,
  type: true,
  createdAt: true,
  updatedAt: true,
} as const;

const countWorkflowsByCredential = async (userId: string) => {
  const rows = await prisma.$queryRaw<
    Array<{ credentialId: string; workflowCount: number }>
  >`
    SELECT node."data"->>'credentialId' AS "credentialId",
           COUNT(DISTINCT node."workflowId")::int AS "workflowCount"
    FROM "Node" node
    JOIN "Workflow" workflow ON workflow."id" = node."workflowId"
    WHERE workflow."userId" = ${userId}
      AND node."data"->>'credentialId' <> ''
    GROUP BY 1
  `;
  return new Map(
    rows.map(({ credentialId, workflowCount }) => [
      credentialId,
      workflowCount,
    ]),
  );
};

export const getCredentialOverview = async (userId: string) => {
  const [credentials, workflowCounts] = await Promise.all([
    prisma.credential.findMany({
      where: { userId },
      select: credentialPublicSelect,
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      take: MAX_LISTED_CREDENTIALS + 1,
    }),
    countWorkflowsByCredential(userId),
  ]);

  return {
    credentials: credentials.slice(0, MAX_LISTED_CREDENTIALS).map(
      (credential): SavedCredential => ({
        ...credential,
        workflowCount: workflowCounts.get(credential.id) ?? 0,
      }),
    ),
    hasMore: credentials.length > MAX_LISTED_CREDENTIALS,
  };
};
