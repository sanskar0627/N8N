import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import {
  CONFIRM_IT_IS_YOU,
  canRemoveAccount,
  isFreshSession,
  PASSWORD_PROVIDER,
  SESSION_NOT_FRESH,
} from "@/features/account/lib/sign-in-methods";
import { cleanName, getNameProblem } from "../lib/profile";

export const PRIVATE_AUTH_PATHS = [
  "/list-sessions",
  "/unlink-account",
  "/delete-user/callback",
  "/verify-password",
];

const refuse = (code: string, message: string) =>
  new APIError("BAD_REQUEST", { code, message });

export const createAuthGuard = (enabledProviders: readonly string[]) =>
  createAuthMiddleware(async (ctx) => {
    if (ctx.path === "/update-user") {
      if (Object.keys(ctx.body ?? {}).some((field) => field !== "name")) {
        throw refuse("NOT_EDITABLE", "Only your name can be changed.");
      }
      const problem = getNameProblem(ctx.body?.name);
      if (problem) throw refuse("INVALID_NAME", problem);
      return { context: { body: { name: cleanName(ctx.body.name) } } };
    }

    if (
      ctx.path !== "/link-social" &&
      ctx.path !== "/unlink-account" &&
      ctx.path !== "/delete-user"
    ) {
      return;
    }

    const session = await getSessionFromCtx(ctx);
    if (!session) return;

    if (ctx.path === "/link-social") {
      if (!isFreshSession(session.session)) {
        throw refuse(SESSION_NOT_FRESH, CONFIRM_IT_IS_YOU);
      }
      return;
    }

    const accounts = await ctx.context.internalAdapter.findAccounts(
      session.user.id,
    );
    if (ctx.path === "/unlink-account") {
      if (!canRemoveAccount(accounts, ctx.body?.accountId, enabledProviders)) {
        throw refuse(
          "LAST_WAY_IN",
          "This is your only way to sign in. Set a password or connect another account first.",
        );
      }
      return;
    }

    const hasPassword = accounts.some(
      ({ providerId, password }) =>
        providerId === PASSWORD_PROVIDER && password,
    );
    if (hasPassword && !ctx.body?.password) {
      throw refuse("PASSWORD_REQUIRED", "Enter your password to continue");
    }
  });
