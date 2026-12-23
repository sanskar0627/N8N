import "server-only";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getSafeReturnPath, loginPath } from "../lib/return-path";

export const requireSession = async (returnTo: string) => {
  const session = await getSession();
  if (!session) redirect(loginPath(returnTo));
  return session;
};

export const redirectIfSignedIn = async (returnTo: unknown) => {
  if (await getSession()) redirect(getSafeReturnPath(returnTo));
};
