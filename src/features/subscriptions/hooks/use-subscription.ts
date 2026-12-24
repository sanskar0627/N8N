import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";

export const useSubscription = () => {
  const trpc = useTRPC();

  return useQuery(
    trpc.billing.customerState.queryOptions(undefined, {
      retry: false,
      staleTime: ({ state }) =>
        state.data?.isOwner ||
        state.data?.trialEndsAt ||
        state.data?.activeSubscriptions.length
          ? 5 * 60_000
          : 20_000,
    }),
  );
};

export const useHasActiveSubscription = () => {
  const { data: customerState, isLoading } = useSubscription();
  const subscriptions = customerState?.activeSubscriptions;
  const isOwner = customerState?.isOwner === true;
  const isSubscribed = Boolean(subscriptions?.length);
  const trialEndsAt = customerState?.trialEndsAt ?? null;
  const isTrial =
    !isOwner &&
    !isSubscribed &&
    trialEndsAt !== null &&
    trialEndsAt.getTime() > Date.now();
  const isFreePlan =
    customerState?.isOwner === false && !isSubscribed && !isTrial;

  return {
    hasActiveSubscription: isSubscribed,
    hasIncludedPro: isOwner && !isSubscribed,
    isPro: isOwner || isSubscribed || isTrial,
    isFreePlan,
    canTryPro: isFreePlan && trialEndsAt === null,
    trialEndsAt: isTrial ? trialEndsAt : null,
    subscription: subscriptions?.[0],
    isLoading,
  };
};
