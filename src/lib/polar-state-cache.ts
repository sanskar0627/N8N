const ACTIVE_TTL_MS = 5 * 60 * 1000;
const INACTIVE_TTL_MS = 15 * 1000;
const OUTAGE_GRACE_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 5_000;

type Entry<T> = { state: T; active: boolean; fetchedAt: number };

export const createCustomerStateCache = <U extends { id: string }, T>(
  load: (user: U) => Promise<T | null>,
  isActive: (state: T) => boolean,
  now: () => number = Date.now,
) => {
  const entries = new Map<string, Entry<T>>();
  const inFlight = new Map<string, Promise<T | null>>();

  const refresh = async (user: U) => {
    const state = await load(user);
    if (state !== null) {
      entries.delete(user.id);
      entries.set(user.id, {
        state,
        active: isActive(state),
        fetchedAt: now(),
      });
      if (entries.size > MAX_ENTRIES) {
        const oldest = entries.keys().next().value;
        if (oldest !== undefined) entries.delete(oldest);
      }
      return state;
    }

    const last = entries.get(user.id);
    return last?.active && now() - last.fetchedAt < OUTAGE_GRACE_MS
      ? last.state
      : null;
  };

  return {
    get: (
      user: U,
      options?: { recheckInactive?: boolean },
    ): Promise<T | null> => {
      const entry = entries.get(user.id);
      const ttl = entry?.active
        ? ACTIVE_TTL_MS
        : options?.recheckInactive
          ? 0
          : INACTIVE_TTL_MS;
      if (entry && now() - entry.fetchedAt < ttl) {
        return Promise.resolve(entry.state);
      }

      const pending = inFlight.get(user.id);
      if (pending) return pending;

      const request = refresh(user).finally(() => inFlight.delete(user.id));
      inFlight.set(user.id, request);
      return request;
    },
    forget: (userId: string) => entries.delete(userId),
  };
};
