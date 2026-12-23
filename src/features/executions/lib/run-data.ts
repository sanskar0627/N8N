export const MAX_HELD_PER_USER = 128 * 1_048_576;

export const TOO_MUCH_DATA_MESSAGE =
  "Your running workflows are holding too much data, so this one was stopped. Ask for less data in each step, or run fewer at the same time.";

const OBJECT_SIZE = 64;
const VALUE_SIZE = 16;

const globalForRunData = globalThis as unknown as {
  __m9mHeldRunData?: Map<string, number>;
};
globalForRunData.__m9mHeldRunData ??= new Map();
const heldByUser = globalForRunData.__m9mHeldRunData;

export const measureData = (value: unknown): number => {
  let size = 0;
  const waiting: unknown[] = [value];
  while (waiting.length > 0) {
    const item = waiting.pop();
    size += VALUE_SIZE;
    if (typeof item === "string") size += item.length;
    if (!item || typeof item !== "object") continue;
    size += OBJECT_SIZE;
    if (Array.isArray(item)) {
      for (const child of item) waiting.push(child);
      continue;
    }
    for (const [key, child] of Object.entries(item)) {
      size += key.length;
      waiting.push(child);
    }
  }
  return size;
};

export const openRunData = (userId: string) => {
  let held = 0;

  const change = (size: number) => {
    held += size;
    const total = (heldByUser.get(userId) ?? 0) + size;
    if (total > 0) heldByUser.set(userId, total);
    else heldByUser.delete(userId);
  };

  return {
    hold: (value: unknown) => {
      const size = measureData(value);
      const isAllowed =
        (heldByUser.get(userId) ?? 0) + size <= MAX_HELD_PER_USER;
      if (isAllowed) change(size);
      return isAllowed;
    },
    release: () => change(-held),
  };
};
