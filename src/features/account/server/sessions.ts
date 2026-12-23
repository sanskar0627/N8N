import { TRPCError } from "@trpc/server";
import prisma from "@/lib/db";
import { describeDevice } from "../lib/device";

export type DeviceSession = {
  id: string;
  label: string;
  isPhone: boolean;
  isCurrent: boolean;
  signedInAt: Date;
  lastSeenAt: Date;
};

export const listDevices = async (
  userId: string,
  currentSessionId: string,
): Promise<DeviceSession[]> => {
  const sessions = await prisma.session.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { updatedAt: "desc" },
    select: { id: true, userAgent: true, createdAt: true, updatedAt: true },
  });

  return sessions
    .map(({ id, userAgent, createdAt, updatedAt }) => ({
      id,
      ...describeDevice(userAgent),
      isCurrent: id === currentSessionId,
      signedInAt: createdAt,
      lastSeenAt: updatedAt,
    }))
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));
};

export const findSessionToken = async (userId: string, sessionId: string) => {
  const session = await prisma.session.findFirst({
    where: { id: sessionId, userId },
    select: { token: true },
  });
  if (!session) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This device is already signed out.",
    });
  }
  return session.token;
};
