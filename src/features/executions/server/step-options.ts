import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { readCredentialValue } from "@/features/credentials/lib/credential-value";
import {
  listAirtableBases,
  listAirtableTables,
} from "@/features/executions/lib/airtable";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { listGithubRepos } from "@/features/executions/lib/github";
import {
  getNotionDatabaseFields,
  listNotionDatabases,
} from "@/features/executions/lib/notion";
import { createRateLimiter } from "@/features/triggers/lib/rate-limit";
import { CredentialType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

const TIMEOUT_MS = 20_000;

const allowLookup = createRateLimiter(60);

const credentialInput = z.object({ credentialId: z.string().min(1).max(128) });

const lookUp = async <T>(
  { userId, credentialId }: { userId: string; credentialId: string },
  type: CredentialType,
  load: (token: string, signal: AbortSignal) => Promise<T>,
): Promise<T> => {
  if (!allowLookup(userId).allowed) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many lookups in a row. Wait a minute and try again.",
    });
  }

  const credential = await prisma.credential.findFirst({
    where: { id: credentialId, userId, type },
    select: { value: true },
  });
  if (!credential) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This credential was removed. Pick another one.",
    });
  }

  const token = readCredentialValue(credential.value);
  try {
    return await load(token, AbortSignal.timeout(TIMEOUT_MS));
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: toUserErrorMessage(error).replace(
        /^(?:GitHub|Notion|Airtable): /,
        "",
      ),
    });
  }
};

export const stepOptionsRouter = createTRPCRouter({
  githubRepos: protectedProcedure
    .input(credentialInput)
    .query(({ ctx, input }) =>
      lookUp(
        { ...input, userId: ctx.auth.user.id },
        CredentialType.GITHUB,
        listGithubRepos,
      ),
    ),

  notionDatabases: protectedProcedure
    .input(credentialInput)
    .query(({ ctx, input }) =>
      lookUp(
        { ...input, userId: ctx.auth.user.id },
        CredentialType.NOTION,
        listNotionDatabases,
      ),
    ),

  notionFields: protectedProcedure
    .input(credentialInput.extend({ dataSourceId: z.string().max(64) }))
    .query(({ ctx, input }) =>
      lookUp(
        { ...input, userId: ctx.auth.user.id },
        CredentialType.NOTION,
        (token, signal) =>
          getNotionDatabaseFields(token, input.dataSourceId, signal),
      ),
    ),

  airtableBases: protectedProcedure
    .input(credentialInput)
    .query(({ ctx, input }) =>
      lookUp(
        { ...input, userId: ctx.auth.user.id },
        CredentialType.AIRTABLE,
        listAirtableBases,
      ),
    ),

  airtableTables: protectedProcedure
    .input(credentialInput.extend({ baseId: z.string().max(64) }))
    .query(({ ctx, input }) =>
      lookUp(
        { ...input, userId: ctx.auth.user.id },
        CredentialType.AIRTABLE,
        (token, signal) => listAirtableTables(token, input.baseId, signal),
      ),
    ),
});
