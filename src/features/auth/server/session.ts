import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getSafeReturnPath, loginPath } from "../lib/return-path";

const getSession = async () =>
  auth.api.getSession({ headers: await headers() });

export const requireSession = async (returnTo: string) => {
  const session = await getSession();
  if (!session) redirect(loginPath(returnTo));
  return session;
};

export const redirectIfSignedIn = async (returnTo: unknown) => {
  if (await getSession()) redirect(getSafeReturnPath(returnTo));
};
