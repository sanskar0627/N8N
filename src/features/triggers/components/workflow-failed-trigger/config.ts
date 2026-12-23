export const MAX_WATCHED_WORKFLOWS = 100;

export const readWatchedWorkflows = (value: unknown): string[] =>
  Array.isArray(value)
    ? [
        ...new Set(
          value.filter(
            (id): id is string =>
              typeof id === "string" && id.length > 0 && id.length <= 128,
          ),
        ),
      ].slice(0, MAX_WATCHED_WORKFLOWS)
    : [];

export const isWatching = (value: unknown, workflowId: string) => {
  const watched = readWatchedWorkflows(value);
  return watched.length === 0 || watched.includes(workflowId);
};
