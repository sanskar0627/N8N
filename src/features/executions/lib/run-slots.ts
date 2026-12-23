const MAX_RUNNING_PER_USER = 10;
const MAX_OPEN_PER_USER = 60;

type Line = { running: number; waiting: Array<() => void> };

const globalForSlots = globalThis as unknown as {
  __m9mRunLines?: Map<string, Line>;
};
globalForSlots.__m9mRunLines ??= new Map();
const lines = globalForSlots.__m9mRunLines;

export const TOO_MANY_RUNS_MESSAGE =
  "Too many of your runs are still going, so this one was not started. Wait for them to finish, then try again.";

export const hasTooManyRuns = (userId: string) => {
  const line = lines.get(userId);
  return Boolean(
    line && line.running + line.waiting.length >= MAX_OPEN_PER_USER,
  );
};

export const withRunSlot = async <T>(
  userId: string,
  work: () => Promise<T>,
): Promise<T> => {
  const line = lines.get(userId) ?? { running: 0, waiting: [] };
  lines.set(userId, line);

  if (line.running < MAX_RUNNING_PER_USER) line.running++;
  else await new Promise<void>((resolve) => line.waiting.push(resolve));

  try {
    return await work();
  } finally {
    const next = line.waiting.shift();
    if (next) next();
    else if (--line.running === 0) lines.delete(userId);
  }
};
