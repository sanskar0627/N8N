import { PRO_TRIAL_DAYS } from "@/config/constants";
import prisma from "@/lib/db";

const DAY_MS = 24 * 60 * 60_000;

export const isTrialOn = (endsAt: Date | null, now = Date.now()) =>
  endsAt !== null && endsAt.getTime() > now;

export const findTrialEnd = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { proTrialEndsAt: true },
  });
  return user?.proTrialEndsAt ?? null;
};

export const hasTrial = async (userId: string) =>
  isTrialOn(await findTrialEnd(userId));

export const startTrial = async (userId: string, now = Date.now()) => {
  const { count } = await prisma.user.updateMany({
    where: { id: userId, proTrialEndsAt: null },
    data: { proTrialEndsAt: new Date(now + PRO_TRIAL_DAYS * DAY_MS) },
  });
  const endsAt = await findTrialEnd(userId);
  return count === 1 || isTrialOn(endsAt, now) ? endsAt : null;
};
