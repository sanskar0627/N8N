import { TRPCClientError } from "@trpc/client";

const getStatus = (error: unknown): number | undefined =>
  error instanceof TRPCClientError ? error.data?.httpStatus : undefined;

export const isUnauthorizedError = (error: unknown) => getStatus(error) === 401;

export const shouldRetryQuery = (failureCount: number, error: unknown) => {
  const status = getStatus(error);
  if (status && status >= 400 && status < 500) return false;
  return failureCount < 2;
};
