import { redactSecretsInText } from "@/features/executions/lib/redact-execution-output";

const MAX_ERROR_LENGTH = 1_000;

const DATABASE_BUSY = "timeout exceeded when trying to connect";

const toStorableText = (value: string) =>
  redactSecretsInText(value.replaceAll("\u0000", "")).toWellFormed();

export const toUserErrorMessage = (error: unknown) => {
  if (!(error instanceof Error) || !error.message) {
    return "The run failed for an unknown reason.";
  }

  if (
    error.name.startsWith("PrismaClient") ||
    error.message.includes(DATABASE_BUSY)
  ) {
    return "Something went wrong on our side. Please run the workflow again.";
  }

  const message = toStorableText(error.message).trim();
  return message.length > MAX_ERROR_LENGTH
    ? `${message.slice(0, MAX_ERROR_LENGTH).toWellFormed()}…`
    : message;
};

export const toStoredErrorStack = (error: unknown) =>
  error instanceof Error && error.stack
    ? toStorableText(error.stack).slice(0, 8_000)
    : null;
