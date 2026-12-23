export const PASSWORD_PROVIDER = "credential";

export const FRESH_SESSION_SECONDS = 24 * 60 * 60;

export const SESSION_NOT_FRESH = "SESSION_NOT_FRESH";
export const CONFIRM_IT_IS_YOU = "Confirm it's you first, then try again.";

export const isFreshSession = (
  session: { createdAt: Date | string },
  now = Date.now(),
) => now - new Date(session.createdAt).getTime() < FRESH_SESSION_SECONDS * 1000;

type Account = { id: string; providerId: string };

export const canRemoveAccount = (
  accounts: readonly Account[],
  accountId: string,
  enabledProviders: readonly string[],
) =>
  accounts.some(
    ({ id, providerId }) =>
      id !== accountId &&
      (providerId === PASSWORD_PROVIDER ||
        enabledProviders.includes(providerId)),
  );
