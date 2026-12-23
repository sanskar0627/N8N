import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { CREDENTIAL_TYPES } from "@/features/credentials/config";
import {
  createCredentialSchema,
  updateCredentialSchema,
} from "@/features/credentials/schema";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { listTelegramChats } from "@/features/executions/lib/telegram";
import { createRateLimiter } from "@/features/triggers/lib/rate-limit";
import prisma from "@/lib/db";
import { notFoundAs } from "@/trpc/errors";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { checkConnection } from "../lib/check-connection";
import {
  readCredentialValue,
  storeCredentialValue,
} from "../lib/credential-value";
import { getCredentialValueProblem } from "../lib/token-format";
import { credentialPublicSelect, getCredentialOverview } from "./overview";

const allowCheck = createRateLimiter(20);

export const credentialsRouter = createTRPCRouter({
  create: protectedProcedure
    .input(createCredentialSchema)
    .mutation(({ ctx, input }) =>
      prisma.credential.create({
        data: {
          name: input.name,
          type: input.type,
          value: storeCredentialValue(input.value),
          userId: ctx.auth.user.id,
        },
        select: credentialPublicSelect,
      }),
    ),

  update: protectedProcedure
    .input(updateCredentialSchema)
    .mutation(async ({ ctx, input }) => {
      const existing = await prisma.credential.findFirst({
        where: { id: input.id, userId: ctx.auth.user.id },
        select: { id: true, type: true },
      });

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Credential not found",
        });
      }

      const problem = input.value
        ? getCredentialValueProblem(existing.type, input.value)
        : null;
      if (problem) {
        throw new TRPCError({ code: "BAD_REQUEST", message: problem });
      }

      return prisma.credential.update({
        where: { id: existing.id },
        data: {
          name: input.name,
          ...(input.value ? { value: storeCredentialValue(input.value) } : {}),
        },
        select: credentialPublicSelect,
      });
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const credential = await prisma.credential.findFirst({
        where: { id: input.id, userId: ctx.auth.user.id },
        select: credentialPublicSelect,
      });

      if (!credential) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Credential not found",
        });
      }

      const workflows = await prisma.workflow.findMany({
        where: {
          userId: ctx.auth.user.id,
          nodes: {
            some: { data: { path: ["credentialId"], equals: input.id } },
          },
        },
        select: { name: true },
        orderBy: { updatedAt: "desc" },
      });

      if (workflows.length > 0) {
        const names = workflows.slice(0, 3).map(({ name }) => `"${name}"`);
        const others = workflows.length - names.length;
        throw new TRPCError({
          code: "CONFLICT",
          message: `This credential is used by ${names.join(", ")}${others > 0 ? ` and ${others} more` : ""}. Choose another credential there first.`,
        });
      }

      await notFoundAs(
        prisma.credential.delete({ where: { id: credential.id } }),
        "Credential not found",
      );
      return credential;
    }),

  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const credential = await prisma.credential.findFirst({
        where: { id: input.id, userId: ctx.auth.user.id },
        select: credentialPublicSelect,
      });

      if (!credential) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Credential not found",
        });
      }

      return credential;
    }),

  getOverview: protectedProcedure.query(({ ctx }) =>
    getCredentialOverview(ctx.auth.user.id),
  ),

  testConnection: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      if (!allowCheck(ctx.auth.user.id).allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "Too many tests in a row. Wait a minute and try again.",
        });
      }

      const credential = await prisma.credential.findFirst({
        where: { id: input.id, userId: ctx.auth.user.id },
        select: { type: true, value: true },
      });
      if (!credential) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Credential not found",
        });
      }

      return checkConnection(
        credential.type,
        readCredentialValue(credential.value),
      );
    }),

  getByType: protectedProcedure
    .input(z.object({ type: z.enum(CREDENTIAL_TYPES) }))
    .query(({ ctx, input }) =>
      prisma.credential.findMany({
        where: { userId: ctx.auth.user.id, type: input.type },
        select: credentialPublicSelect,
        orderBy: { name: "asc" },
      }),
    ),

  findTelegramChats: protectedProcedure
    .input(z.object({ credentialId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const credential = await prisma.credential.findFirst({
        where: {
          id: input.credentialId,
          userId: ctx.auth.user.id,
          type: "TELEGRAM",
        },
        select: { value: true },
      });
      if (!credential) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "This bot was removed from your credentials. Pick another.",
        });
      }

      const token = readCredentialValue(credential.value);
      try {
        return await listTelegramChats(token, AbortSignal.timeout(15_000));
      } catch (error) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: toUserErrorMessage(error).replace(/^Telegram: /, ""),
        });
      }
    }),
});
