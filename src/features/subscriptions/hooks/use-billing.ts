import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "@/trpc/client";

const openBillingUrl = ({ url }: { url: string }) => {
  window.location.assign(url);
};

const READABLE_CODES = new Set([
  "BAD_REQUEST",
  "FORBIDDEN",
  "SERVICE_UNAVAILABLE",
]);

export const showBillingError =
  (fallback: string) =>
  (error: { message: string; data?: { code?: string } | null }) => {
    toast.error(
      READABLE_CODES.has(error.data?.code ?? "") && error.message
        ? error.message
        : fallback,
    );
  };

export const useBillingPortal = () => {
  const trpc = useTRPC();

  return useMutation(
    trpc.billing.portal.mutationOptions({
      onSuccess: openBillingUrl,
      onError: showBillingError(
        "Couldn't open billing. Try again in a moment.",
      ),
    }),
  );
};

export const useBillingCheckout = () => {
  const trpc = useTRPC();

  return useMutation(
    trpc.billing.checkout.mutationOptions({
      onSuccess: openBillingUrl,
      onError: showBillingError(
        "Couldn't start checkout. Try again in a moment.",
      ),
    }),
  );
};
