import {
  defaultShouldDehydrateQuery,
  QueryClient,
} from "@tanstack/react-query";

const MAX_RETRIES = 2;

export const shouldRetryQuery = (failureCount: number, error: unknown) => {
  const status = (error as { data?: { httpStatus?: number } } | null)?.data
    ?.httpStatus;
  const isClientError =
    status !== undefined &&
    status >= 400 &&
    status < 500 &&
    status !== 408 &&
    status !== 429;

  return !isClientError && failureCount < MAX_RETRIES;
};

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30 * 1000,
        retry: shouldRetryQuery,
      },
      mutations: { networkMode: "always" },
      dehydrate: {
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
      },
    },
  });
}
