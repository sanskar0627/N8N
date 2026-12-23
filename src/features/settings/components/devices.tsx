"use client";

import { useMutation } from "@tanstack/react-query";
import { MonitorIcon, SmartphoneIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { RelativeTime } from "@/components/relative-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DeviceSession } from "@/features/account/server/sessions";
import { getAuthErrorMessage } from "@/features/auth/lib/auth-error";
import { authClient } from "@/lib/auth-client";
import { useTRPC } from "@/trpc/client";
import { PendingButton } from "./pending-button";
import { SettingCard } from "./setting-card";

const SHOWN_AT_FIRST = 5;

export const Devices = ({ devices }: { devices: DeviceSession[] }) => {
  const router = useRouter();
  const trpc = useTRPC();
  const [isShowingAll, setIsShowingAll] = useState(false);
  const [isSigningOutAll, setIsSigningOutAll] = useState(false);
  const signOutDevice = useMutation(
    trpc.account.signOutDevice.mutationOptions({
      onSuccess: () => {
        toast.success("Device signed out");
        router.refresh();
      },
      onError: (error) => {
        toast.error("Couldn't sign out that device", {
          description: error.message,
        });
        router.refresh();
      },
    }),
  );

  const signOutOthers = async () => {
    setIsSigningOutAll(true);
    const { error } = await authClient
      .revokeOtherSessions()
      .catch(() => ({ error: {} }));
    setIsSigningOutAll(false);
    if (error) {
      toast.error("Couldn't sign out your other devices", {
        description: getAuthErrorMessage(error),
      });
      return;
    }
    toast.success("All other devices are signed out");
    router.refresh();
  };

  const shown = isShowingAll ? devices : devices.slice(0, SHOWN_AT_FIRST);

  return (
    <SettingCard
      title="Signed-in devices"
      description="Don't recognise one? Sign it out, then change your password."
      action={
        devices.length > 1 && (
          <PendingButton
            variant="outline"
            isPending={isSigningOutAll}
            onClick={signOutOthers}
          >
            Sign out all others
          </PendingButton>
        )
      }
    >
      <ul className="divide-y rounded-lg border">
        {shown.map(
          ({ id, label, isPhone, isCurrent, signedInAt, lastSeenAt }) => {
            const Icon = isPhone ? SmartphoneIcon : MonitorIcon;
            return (
              <li
                key={id}
                className="flex items-center justify-between gap-3 px-3 py-3 sm:px-4"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {label}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {isCurrent ? (
                        <>
                          Signed in <RelativeTime value={signedInAt} />
                        </>
                      ) : (
                        <>
                          Last seen <RelativeTime value={lastSeenAt} />
                        </>
                      )}
                    </span>
                  </span>
                </span>
                {isCurrent ? (
                  <Badge
                    variant="secondary"
                    className="bg-emerald-50 text-emerald-800"
                  >
                    This device
                  </Badge>
                ) : (
                  <PendingButton
                    variant="ghost"
                    isPending={
                      signOutDevice.isPending &&
                      signOutDevice.variables.sessionId === id
                    }
                    disabled={signOutDevice.isPending || isSigningOutAll}
                    aria-label={`Sign out ${label}`}
                    onClick={() => signOutDevice.mutate({ sessionId: id })}
                  >
                    Sign out
                  </PendingButton>
                )}
              </li>
            );
          },
        )}
      </ul>
      {devices.length > shown.length && (
        <Button variant="ghost" size="sm" onClick={() => setIsShowingAll(true)}>
          Show {devices.length - shown.length} more
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        Last seen is updated about once a day.
      </p>
    </SettingCard>
  );
};
