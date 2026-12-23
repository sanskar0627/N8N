import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";

export const useSubscription = () => {
  const trpc = useTRPC();

  return useQuery(
    trpc.billing.customerState.queryOptions(undefined, {
      retry: false,
      staleTime: ({ state }) =>
        state.data?.activeSubscriptions?.length ? 5 * 60_000 : 20_000,
    }),
  );
};

export const useHasActiveSubscription = () => {
  const { data: customerState, isLoading } = useSubscription();
  const subscriptions = customerState?.activeSubscriptions;

  return {
    hasActiveSubscription: Boolean(subscriptions?.length),
    isFreePlan: subscriptions?.length === 0,
    subscription: subscriptions?.[0],
    isLoading,
  };
};
