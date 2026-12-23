import { loginPath } from "@/features/auth/lib/return-path";
import { isUnauthorizedError } from "@/hooks/query-errors";

type SaveFailure = {
  ok: false;
  error: string;
  action?: { label: string; onClick: () => void };
};

export type SaveResult = { ok: true } | SaveFailure;

const signInInNewTab = {
  label: "Sign in",
  onClick: () => {
    window.open(loginPath(), "_blank", "noopener");
  },
};

export const toSaveFailure = (error: unknown): SaveFailure =>
  isUnauthorizedError(error)
    ? {
        ok: false,
        error:
          "You were signed out. Sign in again in a new tab, then come back here. Your changes are still on this page.",
        action: signInInNewTab,
      }
    : {
        ok: false,
        error: error instanceof Error ? error.message : "Something went wrong",
      };
