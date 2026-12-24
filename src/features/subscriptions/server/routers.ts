import { TRPCError } from "@trpc/server";
import { findPausedSchedules } from "@/features/triggers/server/paused-schedules";
import { isOwnerAccount } from "@/lib/owner-accounts";
import { POLAR_PRO_PRODUCT_ID, polarClient } from "@/lib/polar";
import {
  customerStates,
  getPolarCustomerState,
  hasActivePolarSubscription,
  type PolarUser,
} from "@/lib/polar-customer";
import { findTrialEnd, isTrialOn, startTrial } from "@/lib/pro-trial";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

const BILLING_UNAVAILABLE =
  "Billing is unavailable right now. Try again in a moment.";

const callPolar = async <T>(request: Promise<T>) => {
  try {
    return await request;
  } catch (error) {
    console.error("[polar] billing request failed", error);
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: BILLING_UNAVAILABLE,
    });
  }
};

const requirePolarCustomer = async (user: PolarUser) => {
  const customer = await customerStates.get(user, { recheckInactive: true });

  if (!customer) {
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: BILLING_UNAVAILABLE,
    });
  }

  return customer;
};

export const billingRouter = createTRPCRouter({
  portal: protectedProcedure.mutation(async ({ ctx }) => {
    const customer = await requirePolarCustomer(ctx.auth.user);
    if (!customer.id) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message:
          "This email already has billing under another account. Sign in to that account to manage it.",
      });
    }
    const session = await callPolar(
      polarClient.customerSessions.create({
        customerId: customer.id,
        returnUrl: process.env.BETTER_AUTH_URL || undefined,
      }),
    );

    customerStates.forget(ctx.auth.user.id);
    return { url: session.customerPortalUrl };
  }),

  customerState: protectedProcedure.query(async ({ ctx }) => {
    const [state, trialEndsAt] = await Promise.all([
      getPolarCustomerState({
        id: ctx.auth.user.id,
        email: ctx.auth.user.email,
        name: ctx.auth.user.name,
        emailVerified: ctx.auth.user.emailVerified,
      }),
      findTrialEnd(ctx.auth.user.id),
    ]);
    const isOwner = isOwnerAccount(ctx.auth.user);
    if (!state && !isOwner && !isTrialOn(trialEndsAt)) return null;
    return {
      activeSubscriptions: state?.activeSubscriptions ?? [],
      isOwner,
      trialEndsAt,
    };
  }),

  startTrial: protectedProcedure.mutation(async ({ ctx }) => {
    const { user } = ctx.auth;
    const state = isOwnerAccount(user)
      ? null
      : await getPolarCustomerState(user);
    if (isOwnerAccount(user) || hasActivePolarSubscription(state)) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This account already has Pro.",
      });
    }
    const endsAt = await startTrial(user.id);
    if (!endsAt) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This account has already used its free month of Pro.",
      });
    }
    return { endsAt };
  }),

  pausedSchedules: protectedProcedure.query(({ ctx }) =>
    findPausedSchedules(ctx.auth.user),
  ),

  checkout: protectedProcedure.mutation(async ({ ctx }) => {
    if (isOwnerAccount(ctx.auth.user)) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This account already includes Pro. There is nothing to buy.",
      });
    }
    const customer = await requirePolarCustomer(ctx.auth.user);

    if (customer.id && hasActivePolarSubscription(customer)) {
      const session = await callPolar(
        polarClient.customerSessions.create({
          customerId: customer.id,
          returnUrl: process.env.BETTER_AUTH_URL || undefined,
        }),
      );
      return { url: session.customerPortalUrl };
    }

    const checkout = await callPolar(
      polarClient.checkouts.create({
        products: [POLAR_PRO_PRODUCT_ID],
        ...(customer.id
          ? { customerId: customer.id }
          : { externalCustomerId: ctx.auth.user.id }),
        customerEmail: ctx.auth.user.email,
        successUrl: process.env.POLAR_SUCCESS_URL || undefined,
        returnUrl: process.env.BETTER_AUTH_URL || undefined,
      }),
    );

    customerStates.forget(ctx.auth.user.id);
    return { url: checkout.url };
  }),
});
