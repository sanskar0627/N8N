export type History<T> = {
  past: T[];
  future: T[];
  lastKey: string | null;
};

const LIMIT = 50;

export const emptyHistory = <T>(): History<T> => ({
  past: [],
  future: [],
  lastKey: null,
});

export const recordHistory = <T>(
  history: History<T>,
  before: T,
  key: string | null = null,
): History<T> => {
  if (key !== null && key === history.lastKey) {
    return history.future.length > 0 ? { ...history, future: [] } : history;
  }
  return {
    past: [...history.past, before].slice(-LIMIT),
    future: [],
    lastKey: key,
  };
};

export const mapHistory = <T>(
  history: History<T>,
  change: (state: T) => T,
): History<T> => ({
  ...history,
  past: history.past.map(change),
  future: history.future.map(change),
});

export const undoHistory = <T>(
  history: History<T>,
  current: T,
): { history: History<T>; state: T } | null => {
  const state = history.past.at(-1);
  if (state === undefined) return null;
  return {
    state,
    history: {
      past: history.past.slice(0, -1),
      future: [current, ...history.future],
      lastKey: null,
    },
  };
};

export const redoHistory = <T>(
  history: History<T>,
  current: T,
): { history: History<T>; state: T } | null => {
  const [state, ...future] = history.future;
  if (state === undefined) return null;
  return {
    state,
    history: { past: [...history.past, current], future, lastKey: null },
  };
};
