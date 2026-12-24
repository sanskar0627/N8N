import "server-only";

import * as Sentry from "@sentry/nextjs";
import { redirect, unstable_rethrow } from "next/navigation";
import { getSession } from "@/lib/session";
import { getSafeReturnPath, loginPath } from "../lib/return-path";
import { withinTime } from "../lib/within-time";

const SESSION_CHECK_MS = 5_000;

export const requireSession = async (returnTo: string) => {
  const session = await getSession();
  if (!session) redirect(loginPath(returnTo));
  return session;
};

export const redirectIfSignedIn = async (returnTo: unknown) => {
  const session = await withinTime(getSession(), SESSION_CHECK_MS).catch(
    (error) => {
      unstable_rethrow(error);
      Sentry.captureException(error);
      return null;
    },
  );
  if (session) redirect(getSafeReturnPath(returnTo));
};
