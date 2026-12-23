import type { ExecutionStatus } from "@/generated/prisma/enums";

const FAST_POLL_MS = 2_000;
const SLOW_POLL_MS = 15_000;
const FAST_POLL_WINDOW_MS = 2 * 60_000;
const GIVE_UP_AFTER_MS = 60 * 60_000;

export const getExecutionPollInterval = (
  executions: { status: ExecutionStatus; startedAt: Date | string }[],
  now = Date.now(),
): number | false => {
  const ages = executions
    .filter((execution) => execution.status === "RUNNING")
    .map((execution) => now - new Date(execution.startedAt).getTime());
  if (ages.length === 0) return false;

  const youngest = Math.min(...ages);
  if (youngest > GIVE_UP_AFTER_MS) return false;
  return youngest > FAST_POLL_WINDOW_MS ? SLOW_POLL_MS : FAST_POLL_MS;
};

export const OUTPUT_PREVIEW_LIMIT = 50_000;

export const getOutputPreview = (
  text: string,
  limit = OUTPUT_PREVIEW_LIMIT,
) => ({
  text: text.length > limit ? text.slice(0, limit) : text,
  isTruncated: text.length > limit,
});

export const splitOutputWarnings = (
  output: unknown,
): { warnings: string[]; value: unknown } => {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return { warnings: [], value: output };
  }

  const { _warnings: found, ...value } = output as Record<string, unknown>;
  if (
    !Array.isArray(found) ||
    !found.every((item): item is string => typeof item === "string")
  ) {
    return { warnings: [], value: output };
  }

  return { warnings: [...new Set(found)], value };
};

export const splitSkippedSteps = (
  output: unknown,
): { skipped: string[]; value: unknown } => {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return { skipped: [], value: output };
  }

  const { _skipped: found, ...value } = output as Record<string, unknown>;
  return Array.isArray(found) &&
    found.every((item): item is string => typeof item === "string")
    ? { skipped: found, value }
    : { skipped: [], value: output };
};
