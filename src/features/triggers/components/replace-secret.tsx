"use client";

import { RotateCwIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

interface ReplaceSecretProps {
  explanation: string;
  warning: string;
  actionLabel: string;
  confirmLabel: string;
  disabled: boolean;
  onConfirm: () => void;
}

export const ReplaceSecret = ({
  explanation,
  warning,
  actionLabel,
  confirmLabel,
  disabled,
  onConfirm,
}: ReplaceSecretProps) => {
  const [isConfirming, setIsConfirming] = useState(false);

  return (
    <section className="flex flex-col gap-3 rounded-md border p-3 text-sm sm:flex-row sm:items-center">
      <p aria-live="polite" className="flex-1 text-muted-foreground">
        {isConfirming ? warning : explanation}
      </p>
      {isConfirming ? (
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setIsConfirming(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() => {
              setIsConfirming(false);
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => setIsConfirming(true)}
        >
          <RotateCwIcon aria-hidden />
          {actionLabel}
        </Button>
      )}
    </section>
  );
};
