const ACTIVE_TTL_MS = 5 * 60 * 1000;
const INACTIVE_TTL_MS = 15 * 1000;
const BACKGROUND_INACTIVE_TTL_MS = 10 * 60 * 1000;
const BACKGROUND_RETRY_MS = 60 * 1000;
const OUTAGE_GRACE_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 5_000;

type Entry<T> = { state: T; active: boolean; fetchedAt: number };

export type PlanLookup = { recheckInactive?: boolean; background?: boolean };

const getInactiveTtl = ({ recheckInactive, background }: PlanLookup) => {
  if (background) return BACKGROUND_INACTIVE_TTL_MS;
  return recheckInactive ? 0 : INACTIVE_TTL_MS;
};

export const createCustomerStateCache = <U extends { id: string }, T>(
  load: (user: U) => Promise<T | null>,
  isActive: (state: T) => boolean,
  now: () => number = Date.now,
) => {
  const entries = new Map<string, Entry<T>>();
  const failedAt = new Map<string, number>();
  const inFlight = new Map<string, Promise<T | null>>();

  const getDuringOutage = (userId: string) => {
    const last = entries.get(userId);
    return last?.active && now() - last.fetchedAt < OUTAGE_GRACE_MS
      ? last.state
      : null;
  };

  const refresh = async (user: U) => {
    const state = await load(user);
    if (state !== null) {
      failedAt.delete(user.id);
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

    if (failedAt.size >= MAX_ENTRIES) failedAt.clear();
    failedAt.set(user.id, now());
    return getDuringOutage(user.id);
  };

  return {
    get: (user: U, lookup: PlanLookup = {}): Promise<T | null> => {
      const entry = entries.get(user.id);
      const ttl = entry?.active ? ACTIVE_TTL_MS : getInactiveTtl(lookup);
      if (entry && now() - entry.fetchedAt < ttl) {
        return Promise.resolve(entry.state);
      }

      const lastFailure = failedAt.get(user.id);
      if (
        lookup.background &&
        lastFailure !== undefined &&
        now() - lastFailure < BACKGROUND_RETRY_MS
      ) {
        return Promise.resolve(getDuringOutage(user.id));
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
