import { TRPCError } from "@trpc/server";
import { FREE_SCHEDULE_LIMIT, PRO_SCHEDULE_LIMIT } from "@/config/constants";
import { TIMED_TRIGGER_TYPES } from "@/features/triggers/lib/timed-triggers";
import type { Prisma } from "@/generated/prisma/client";
import { hasActivePlan, type PolarUser } from "@/lib/polar-customer";

export type ScheduleLimit = () => Promise<number>;

export const createScheduleLimit = (user: PolarUser): ScheduleLimit => {
  let limit: Promise<number> | undefined;
  return () => {
    limit ??= hasActivePlan(user).then((plan) =>
      plan === "active" ? PRO_SCHEDULE_LIMIT : FREE_SCHEDULE_LIMIT,
    );
    return limit;
  };
};

export const countActiveSchedules = (
  client: Pick<Prisma.TransactionClient, "node">,
  userId: string,
) =>
  client.node.count({
    where: {
      type: { in: TIMED_TRIGGER_TYPES },
      data: { path: ["schedule", "active"], equals: true },
      workflow: { userId },
    },
  });

export const assertScheduleLimit = async (
  tx: Prisma.TransactionClient,
  userId: string,
  getLimit: ScheduleLimit = async () => FREE_SCHEDULE_LIMIT,
) => {
  await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
  const active = await countActiveSchedules(tx, userId);
  if (active <= FREE_SCHEDULE_LIMIT) return;

  const limit = await getLimit();
  if (active > limit) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `You can have ${limit} schedules turned on at once${limit < PRO_SCHEDULE_LIMIT ? " on the free plan" : ""}. Turn another one off first. RSS feeds count as schedules too.`,
    });
  }
};
