"use client";

import { Loader2Icon } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getAuthErrorMessage } from "@/features/auth/lib/auth-error";
import { loadAuthClient } from "@/features/auth/lib/load-auth-client";

const PROVIDERS = [
  { id: "google", name: "Google", icon: "/logo/google.svg" },
  { id: "github", name: "GitHub", icon: "/logo/github.svg" },
] as const;

export type SocialProviders = Record<(typeof PROVIDERS)[number]["id"], boolean>;

interface SocialButtonsProps {
  providers: SocialProviders;
  disabled: boolean;
  returnTo: string;
  errorPath: string;
  onError: (message: string | null) => void;
}

export const SocialButtons = ({
  providers,
  disabled,
  returnTo,
  errorPath,
  onError,
}: SocialButtonsProps) => {
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(null);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const signIn = async (provider: (typeof PROVIDERS)[number]["id"]) => {
    setPending(provider);
    onError(null);

    const { error } = await loadAuthClient()
      .then((client) =>
        client.signIn.social({
          provider,
          callbackURL: returnTo,
          errorCallbackURL: errorPath,
        }),
      )
      .catch(() => ({ error: {} }));

    if (error) {
      setPending(null);
      onError(getAuthErrorMessage(error));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {PROVIDERS.filter(({ id }) => providers[id]).map((provider) => (
        <Button
          key={provider.id}
          variant="outline"
          className="w-full"
          type="button"
          disabled={disabled || pending !== null}
          onClick={() => signIn(provider.id)}
        >
          {pending === provider.id ? (
            <Loader2Icon className="size-5 animate-spin" />
          ) : (
            <Image src={provider.icon} alt="" width={20} height={20} />
          )}
          Continue with {provider.name}
        </Button>
      ))}
    </div>
  );
};
