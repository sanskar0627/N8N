import { initTRPC, TRPCError } from "@trpc/server";
import { headers } from "next/headers";
import { cache } from "react";
import superjson from "superjson";
import { auth } from "@/lib/auth";
import { hasActivePlan } from "@/lib/polar-customer";
import { publicErrorMessage, toPublicError } from "./errors";

type Session = Awaited<ReturnType<typeof auth.api.getSession>>;

export const createTRPCContext = cache(async () => {
  let session: Promise<Session> | undefined;

  return {
    getSession: () => {
      session ??= headers().then((requestHeaders) =>
        auth.api.getSession({ headers: requestHeaders }),
      );
      return session;
    },
  };
});

const t = initTRPC
  .context<Awaited<ReturnType<typeof createTRPCContext>>>()
  .create({
    transformer: superjson,
    errorFormatter: ({ shape, error }) => ({
      ...shape,
      message: publicErrorMessage(error),
    }),
  });

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const baseProcedure = t.procedure.use(async ({ next }) => {
  const result = await next();
  if (result.ok) {
    return result;
  }

  const publicError = toPublicError(result.error);
  if (publicError !== result.error) {
    throw publicError;
  }
  return result;
});

export const protectedProcedure = baseProcedure.use(async ({ ctx, next }) => {
  const session = await ctx.getSession();

  if (!session) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Your session has ended. Sign in again.",
    });
  }

  return next({ ctx: { ...ctx, auth: session } });
});

export const premiumProcedure = protectedProcedure.use(
  async ({ ctx, next }) => {
    const plan = await hasActivePlan(ctx.auth.user);

    if (plan !== "active") {
      throw new TRPCError({
        code: plan === "unknown" ? "SERVICE_UNAVAILABLE" : "FORBIDDEN",
        message:
          plan === "unknown"
            ? "We could not check your plan right now. Try again in a moment."
            : "Active subscription required",
      });
    }

    return next({ ctx });
  },
);
