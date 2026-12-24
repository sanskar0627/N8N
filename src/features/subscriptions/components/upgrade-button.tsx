"use client";

import { Button } from "@/components/ui/button";
import { useGetPro } from "../hooks/use-get-pro";

export const UpgradeButton = ({ className }: { className?: string }) => {
  const { getPro, isPending, label, pendingLabel } = useGetPro();

  return (
    <Button
      type="button"
      size="sm"
      className={className}
      disabled={isPending}
      onClick={(event) => {
        event.stopPropagation();
        getPro();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {isPending ? pendingLabel : label}
    </Button>
  );
};
