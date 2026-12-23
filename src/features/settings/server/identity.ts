import "server-only";

import { headers } from "next/headers";
import {
  canRemoveAccount,
  PASSWORD_PROVIDER,
} from "@/features/account/lib/sign-in-methods";
import { getSocialProviders } from "@/features/auth/server/social-providers";
import { auth } from "@/lib/auth";
import type { Identity } from "../components/confirm-identity";
import type { ProviderState } from "../components/connected-accounts";

const PROVIDER_IDS = ["google", "github"] as const;

export const getIdentity = async (
  email: string,
  sessionId: string,
): Promise<{ identity: Identity; providers: ProviderState[] }> => {
  const accounts = await auth.api.listUserAccounts({
    headers: await headers(),
  });
  const available = getSocialProviders();
  const enabled = PROVIDER_IDS.filter((id) => available[id]);

  const providers = PROVIDER_IDS.map((id) => {
    const account = accounts.find(({ providerId }) => providerId === id);
    return {
      id,
      accountId: account?.id ?? null,
      isAvailable: available[id],
      canDisconnect: account
        ? canRemoveAccount(accounts, account.id, enabled)
        : false,
    };
  }).filter(({ accountId, isAvailable }) => accountId || isAvailable);

  return {
    providers,
    identity: {
      email,
      sessionId,
      hasPassword: accounts.some(
        ({ providerId }) => providerId === PASSWORD_PROVIDER,
      ),
      connectedProviders: providers
        .filter(({ accountId, isAvailable }) => accountId && isAvailable)
        .map(({ id }) => id),
    },
  };
};
