"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FREE_WORKFLOW_LIMIT } from "@/config/constants";
import { useBillingCheckout } from "@/features/subscriptions/hooks/use-billing";

interface UpgradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const UpgradeModal = ({ open, onOpenChange }: UpgradeModalProps) => {
  const billingCheckout = useBillingCheckout();

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Upgrade to Pro</AlertDialogTitle>
          <AlertDialogDescription>
            The free plan includes {FREE_WORKFLOW_LIMIT} workflows. Upgrade to
            create more, or delete one you no longer need. Checkout runs in test
            mode, so you won't be charged.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not now</AlertDialogCancel>
          <AlertDialogAction
            disabled={billingCheckout.isPending}
            onClick={(event) => {
              event.preventDefault();
              billingCheckout.mutate();
            }}
          >
            {billingCheckout.isPending
              ? "Opening checkout..."
              : "Upgrade to Pro"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
