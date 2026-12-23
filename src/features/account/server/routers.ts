import { TRPCError } from "@trpc/server";
import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { preferencesSchema } from "../lib/preferences";
import {
  CONFIRM_IT_IS_YOU,
  isFreshSession,
  SESSION_NOT_FRESH,
} from "../lib/sign-in-methods";
import { findSessionToken } from "./sessions";
import { getShell } from "./shell";

const MAX_SEARCHED_WORKFLOWS = 500;

const callAuth = async <T>(request: Promise<T>) => {
  try {
    return await request;
  } catch (error) {
    if (!isAPIError(error) || error.statusCode >= 500) throw error;
    const isStale = error.body?.code === SESSION_NOT_FRESH;
    throw new TRPCError({
      code: isStale ? "PRECONDITION_FAILED" : "BAD_REQUEST",
      message: isStale
        ? CONFIRM_IT_IS_YOU
        : (error.body?.message ?? "That didn't work. Try again."),
    });
  }
};

const freshProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!isFreshSession(ctx.auth.session)) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: CONFIRM_IT_IS_YOU,
    });
  }
  return next();
});

export const accountRouter = createTRPCRouter({
  shell: protectedProcedure.query(async ({ ctx }) => {
    const { id, name, email, image } = ctx.auth.user;
    return { user: { id, name, email, image }, ...(await getShell(id)) };
  }),

  workflowNames: protectedProcedure.query(({ ctx }) =>
    prisma.workflow.findMany({
      where: { userId: ctx.auth.user.id },
      orderBy: { updatedAt: "desc" },
      take: MAX_SEARCHED_WORKFLOWS,
      select: { id: true, name: true },
    }),
  ),

  savePreferences: protectedProcedure
    .input(preferencesSchema)
    .mutation(async ({ ctx, input }) => {
      await prisma.user.update({
        where: { id: ctx.auth.user.id },
        data: { preferences: input },
        select: { id: true },
      });
      return input;
    }),

  setPassword: freshProcedure
    .input(
      z.object({
        newPassword: z
          .string()
          .min(8, "Use at least 8 characters")
          .max(128, "Use at most 128 characters"),
      }),
    )
    .mutation(async ({ input }) => {
      await callAuth(
        auth.api.setPassword({ body: input, headers: await headers() }),
      );
      return { ok: true };
    }),

  disconnect: freshProcedure
    .input(z.object({ accountId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const requestHeaders = await headers();
      await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${ctx.auth.user.id} FOR NO KEY UPDATE`;
          await callAuth(
            auth.api.unlinkAccount({ body: input, headers: requestHeaders }),
          );
        },
        { timeout: 10_000 },
      );
      return { ok: true };
    }),

  signOutDevice: protectedProcedure
    .input(z.object({ sessionId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const token = await findSessionToken(ctx.auth.user.id, input.sessionId);
      await callAuth(
        auth.api.revokeSession({ body: { token }, headers: await headers() }),
      );
      return { ok: true };
    }),
});
