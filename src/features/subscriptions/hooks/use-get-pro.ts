import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PRO_TRIAL_DAYS } from "@/config/constants";
import { useTRPC } from "@/trpc/client";
import { TRY_PRO_LABEL } from "../lib/trial-text";
import { showBillingError, useBillingCheckout } from "./use-billing";
import { useHasActiveSubscription } from "./use-subscription";

export const useStartTrial = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation(
    trpc.billing.startTrial.mutationOptions({
      onSuccess: async () => {
        toast.success(`Pro is on for ${PRO_TRIAL_DAYS} days`, {
          description: "Nothing to pay and nothing to cancel.",
        });
        await queryClient.invalidateQueries(trpc.billing.pathFilter());
        router.refresh();
      },
      onError: showBillingError("Couldn't turn on Pro. Try again in a moment."),
    }),
  );
};

export const useGetPro = () => {
  const { canTryPro } = useHasActiveSubscription();
  const trial = useStartTrial();
  const checkout = useBillingCheckout();

  return canTryPro
    ? {
        isFree: true,
        label: TRY_PRO_LABEL,
        pendingLabel: "Turning on...",
        isPending: trial.isPending,
        getPro: (onDone?: () => void) =>
          trial.mutate(undefined, { onSuccess: onDone }),
      }
    : {
        isFree: false,
        label: "Upgrade to Pro",
        pendingLabel: "Opening checkout...",
        isPending: checkout.isPending,
        getPro: () => checkout.mutate(),
      };
};
