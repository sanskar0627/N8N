import * as Sentry from "@sentry/nextjs";
import prisma from "@/lib/db";

const NEW_ACCOUNT_MS = 60_000;

export const describeSignIn = (
  { createdAt }: { createdAt: Date },
  now = Date.now(),
) => {
  const isNew = now - createdAt.getTime() < NEW_ACCOUNT_MS;
  return {
    title: isNew ? "New account on M9M" : "Someone signed in to M9M",
    event: isNew ? "sign-up" : "sign-in",
  };
};

export const alertAboutSignIn = async ({
  id,
  userId,
}: {
  id: string;
  userId: string;
}) => {
  if (!Sentry.isEnabled()) return;
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, createdAt: true },
    });
    if (!user) return;
    const { title, event } = describeSignIn(user);
    Sentry.captureMessage(title, {
      level: "info",
      user: { email: user.email },
      tags: { account_event: event },
      fingerprint: ["account-event", id],
    });
  } catch (error) {
    console.error("[sign-in alert] could not be sent:", error);
  }
};
