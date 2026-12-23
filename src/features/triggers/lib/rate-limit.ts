type Bucket = { tokens: number; updatedAt: number };

const MAX_BUCKETS = 10_000;

export const createRateLimiter = (
  perMinute: number,
  now: () => number = Date.now,
) => {
  const buckets = new Map<string, Bucket>();

  return (key: string): { allowed: boolean; retryAfterSeconds: number } => {
    const time = now();
    const bucket = buckets.get(key) ?? { tokens: perMinute, updatedAt: time };
    const elapsed = Math.max(0, time - bucket.updatedAt);
    const tokens = Math.min(
      perMinute,
      bucket.tokens + (elapsed * perMinute) / 60_000,
    );
    const allowed = tokens >= 1;

    buckets.delete(key);
    buckets.set(key, {
      tokens: allowed ? tokens - 1 : tokens,
      updatedAt: time,
    });
    if (buckets.size > MAX_BUCKETS) {
      const oldest = buckets.keys().next().value;
      if (oldest !== undefined) buckets.delete(oldest);
    }

    return {
      allowed,
      retryAfterSeconds: allowed
        ? 0
        : Math.ceil(((1 - tokens) * 60) / perMinute),
    };
  };
};
