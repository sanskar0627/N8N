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
import { FREE_WORKFLOW_LIMIT, PRO_TRIAL_DAYS } from "@/config/constants";
import { useGetPro } from "@/features/subscriptions/hooks/use-get-pro";

interface UpgradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const UpgradeModal = ({ open, onOpenChange }: UpgradeModalProps) => {
  const { getPro, isFree, isPending, label, pendingLabel } = useGetPro();

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isFree
              ? `Get Pro free for ${PRO_TRIAL_DAYS} days`
              : "Upgrade to Pro"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            The free plan includes {FREE_WORKFLOW_LIMIT} workflows.{" "}
            {isFree
              ? "With Pro you can make as many as you like. No card, no bill, and nothing to cancel."
              : "Upgrade to create more, or delete one you no longer need. Checkout runs in test mode, so you won't be charged."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not now</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              getPro(() => onOpenChange(false));
            }}
          >
            {isPending ? pendingLabel : label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
