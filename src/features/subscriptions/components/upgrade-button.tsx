"use client";

import { Button } from "@/components/ui/button";
import { useBillingCheckout } from "../hooks/use-billing";

export const UpgradeButton = ({ className }: { className?: string }) => {
  const billingCheckout = useBillingCheckout();

  return (
    <Button
      type="button"
      size="sm"
      className={className}
      disabled={billingCheckout.isPending}
      onClick={(event) => {
        event.stopPropagation();
        billingCheckout.mutate();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {billingCheckout.isPending ? "Opening checkout..." : "Upgrade to Pro"}
    </Button>
  );
};
