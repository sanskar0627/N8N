export const loadAuthClient = async () =>
  (await import("@/lib/auth-client")).authClient;

export const warmAuthClient = () => {
  loadAuthClient().catch(() => {});
};
