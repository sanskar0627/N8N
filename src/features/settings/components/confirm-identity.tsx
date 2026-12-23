"use client";

import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { SecretInput } from "@/components/secret-input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SESSION_NOT_FRESH } from "@/features/account/lib/sign-in-methods";
import { getAuthErrorMessage } from "@/features/auth/lib/auth-error";
import { authClient } from "@/lib/auth-client";
import { useTRPC } from "@/trpc/client";
import { PendingButton } from "./pending-button";
import { Problem } from "./setting-card";

export type SocialProviderId = "google" | "github";

export const PROVIDER_NAMES: Record<SocialProviderId, string> = {
  google: "Google",
  github: "GitHub",
};

export type Identity = {
  email: string;
  sessionId: string;
  hasPassword: boolean;
  connectedProviders: SocialProviderId[];
};

const STALE_CODES = new Set([
  SESSION_NOT_FRESH,
  "SESSION_EXPIRED",
  "PRECONDITION_FAILED",
]);

export const isStaleSessionError = (error: unknown) => {
  const { code, data } = (error ?? {}) as {
    code?: string;
    data?: { code?: string } | null;
  };
  return STALE_CODES.has(code ?? "") || STALE_CODES.has(data?.code ?? "");
};

const ConfirmIdentityDialog = ({
  identity: { email, sessionId, hasPassword, connectedProviders },
  onClose,
  onConfirmed,
}: {
  identity: Identity;
  onClose: () => void;
  onConfirmed: () => void;
}) => {
  const trpc = useTRPC();
  const signOutDevice = useMutation(
    trpc.account.signOutDevice.mutationOptions(),
  );
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    if (!password) {
      setProblem("Enter your password");
      return;
    }
    setIsPending(true);
    const { error } = await authClient.signIn
      .email({ email, password })
      .catch(() => ({ error: {} }));
    if (!error) {
      await signOutDevice.mutateAsync({ sessionId }).catch(() => null);
      onConfirmed();
      return;
    }
    setIsPending(false);
    setProblem(
      "code" in error && error.code === "INVALID_EMAIL_OR_PASSWORD"
        ? "That password isn't right. Try again."
        : getAuthErrorMessage(error),
    );
  };

  const confirmWith = async (provider: SocialProviderId) => {
    setIsPending(true);
    const { error } = await authClient.signIn
      .social({
        provider,
        loginHint: email,
        callbackURL: window.location.pathname,
        errorCallbackURL: window.location.pathname,
      })
      .catch(() => ({ error: {} }));
    if (error) {
      setIsPending(false);
      setProblem(getAuthErrorMessage(error));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent className="motion-reduce:animate-none! sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Confirm it's you</DialogTitle>
          <DialogDescription>
            You signed in a while ago. Sign in once more to make this change.
          </DialogDescription>
        </DialogHeader>
        {hasPassword ? (
          <form noValidate onSubmit={confirm} className="space-y-4">
            <input
              type="email"
              name="email"
              autoComplete="username"
              value={email}
              readOnly
              hidden
            />
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Password for {email}</Label>
              <SecretInput
                id="confirm-password"
                autoFocus
                autoComplete="current-password"
                value={password}
                aria-invalid={problem !== null}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setProblem(null);
                }}
              />
              <Problem>{problem}</Problem>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={onClose}
              >
                Cancel
              </Button>
              <PendingButton type="submit" isPending={isPending}>
                Continue
              </PendingButton>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-3">
            {connectedProviders.map((provider) => (
              <PendingButton
                key={provider}
                type="button"
                variant="outline"
                className="w-full"
                isPending={isPending}
                onClick={() => confirmWith(provider)}
              >
                Continue with {PROVIDER_NAMES[provider]}
              </PendingButton>
            ))}
            <p className="text-sm text-muted-foreground">
              You come back to this page. Then make your change again.
            </p>
            <Problem>{problem}</Problem>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export const useConfirmIdentity = (identity: Identity) => {
  const [retry, setRetry] = useState<{ run: () => void } | null>(null);

  return {
    askThen: (run: () => void) => setRetry({ run }),
    dialog: retry && (
      <ConfirmIdentityDialog
        identity={identity}
        onClose={() => setRetry(null)}
        onConfirmed={() => {
          setRetry(null);
          retry.run();
        }}
      />
    ),
  };
};
