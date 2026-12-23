import type { ExecutionStatus } from "@/generated/prisma/enums";

export const formatExecutionStatus = (status: ExecutionStatus) =>
  status.charAt(0) + status.slice(1).toLowerCase();

const toTimestamp = (value: Date | string) => {
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
};

export const formatExecutionDuration = (
  startedAt: Date | string,
  completedAt?: Date | string | null,
) => {
  if (!completedAt) {
    return null;
  }

  const started = toTimestamp(startedAt);
  const completed = toTimestamp(completedAt);
  if (started === null || completed === null || completed < started) {
    return null;
  }

  const milliseconds = completed - started;
  if (milliseconds < 1000) {
    return `${milliseconds}ms`;
  }

  if (milliseconds < 9950) {
    return `${(milliseconds / 1000).toFixed(1)}s`;
  }

  const totalSeconds = Math.round(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
};
