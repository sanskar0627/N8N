"use client";

import { useMutation } from "@tanstack/react-query";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { getAuthErrorMessage } from "@/features/auth/lib/auth-error";
import { authClient } from "@/lib/auth-client";
import { useTRPC } from "@/trpc/client";
import {
  type Identity,
  isStaleSessionError,
  PROVIDER_NAMES,
  type SocialProviderId,
  useConfirmIdentity,
} from "./confirm-identity";
import { PendingButton } from "./pending-button";
import { Problem, SettingCard } from "./setting-card";

export type ProviderState = {
  id: SocialProviderId;
  accountId: string | null;
  isAvailable: boolean;
  canDisconnect: boolean;
};

export const ConnectedAccounts = ({
  providers,
  identity,
  linkError,
}: {
  providers: ProviderState[];
  identity: Identity;
  linkError: string | null;
}) => {
  const router = useRouter();
  const trpc = useTRPC();
  const { askThen, dialog } = useConfirmIdentity(identity);
  const disconnect = useMutation(trpc.account.disconnect.mutationOptions());
  const [pendingId, setPendingId] = useState<SocialProviderId | null>(null);
  const [problem, setProblem] = useState(linkError);

  const handleError = (error: unknown, retry: () => void, message: string) => {
    setPendingId(null);
    if (isStaleSessionError(error)) askThen(retry);
    else setProblem(message);
  };

  const connect = async (id: SocialProviderId) => {
    setPendingId(id);
    setProblem(null);
    const { error } = await authClient
      .linkSocial({
        provider: id,
        callbackURL: "/settings/sign-in",
        errorCallbackURL: "/settings/sign-in",
      })
      .catch(() => ({ error: {} }));
    if (error) {
      handleError(error, () => connect(id), getAuthErrorMessage(error));
    }
  };

  const remove = async (id: SocialProviderId, accountId: string) => {
    setPendingId(id);
    setProblem(null);
    try {
      await disconnect.mutateAsync({ accountId });
      setPendingId(null);
      toast.success(`${PROVIDER_NAMES[id]} disconnected`);
      router.refresh();
    } catch (error) {
      handleError(error, () => remove(id, accountId), (error as Error).message);
    }
  };

  return (
    <SettingCard
      title="Connected accounts"
      description="Sign in with one click. You can connect more than one."
    >
      <Problem>{problem}</Problem>
      <ul className="divide-y rounded-lg border">
        {providers.map(({ id, accountId, isAvailable, canDisconnect }) => (
          <li
            key={id}
            className="flex items-center justify-between gap-3 px-3 py-3 sm:px-4"
          >
            <span className="flex min-w-0 items-center gap-3">
              <Image
                src={`/logo/${id}.svg`}
                alt=""
                width={20}
                height={20}
                className="shrink-0"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium">
                  {PROVIDER_NAMES[id]}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {!accountId
                    ? isAvailable
                      ? "Not connected"
                      : "Not available right now"
                    : canDisconnect
                      ? "Connected"
                      : "Connected. Your only way to sign in, so set a password before you remove it."}
                </span>
              </span>
            </span>
            {accountId ? (
              <PendingButton
                variant="outline"
                isPending={pendingId === id}
                disabled={!canDisconnect || pendingId !== null}
                aria-label={`Disconnect ${PROVIDER_NAMES[id]}`}
                onClick={() => remove(id, accountId)}
              >
                Disconnect
              </PendingButton>
            ) : (
              isAvailable && (
                <PendingButton
                  variant="outline"
                  isPending={pendingId === id}
                  disabled={pendingId !== null}
                  aria-label={`Connect ${PROVIDER_NAMES[id]}`}
                  onClick={() => connect(id)}
                >
                  Connect
                </PendingButton>
              )
            )}
          </li>
        ))}
      </ul>
      {dialog}
    </SettingCard>
  );
};
