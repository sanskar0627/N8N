import { Loader2Icon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

export const PendingButton = ({
  isPending,
  disabled,
  children,
  ...props
}: ComponentProps<typeof Button> & { isPending: boolean }) => (
  <Button
    size="sm"
    disabled={disabled || isPending}
    aria-busy={isPending}
    {...props}
  >
    {isPending && <Loader2Icon aria-hidden className="animate-spin" />}
    {children}
  </Button>
);
