import { prefetch, trpc } from "@/trpc/server";

export const prefetchCredentials = () =>
  prefetch(trpc.credentials.getOverview.queryOptions());
