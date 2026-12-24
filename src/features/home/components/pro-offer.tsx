"use client";

import { Loader2Icon, StarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PRO_RUN_HISTORY_DAYS,
  PRO_SCHEDULE_LIMIT,
  PRO_TRIAL_DAYS,
} from "@/config/constants";
import { useStartTrial } from "@/features/subscriptions/hooks/use-get-pro";
import { useHasActiveSubscription } from "@/features/subscriptions/hooks/use-subscription";
import { TRY_PRO_LABEL } from "@/features/subscriptions/lib/trial-text";

export const ProOffer = () => {
  const { isPro } = useHasActiveSubscription();
  const { mutate, isPending, isSuccess } = useStartTrial();
  if (isPro) return null;

  return (
    <section
      aria-label="Free month of Pro"
      className="flex flex-col gap-4 rounded-xl border border-primary/30 bg-background p-4 sm:flex-row sm:items-center sm:px-5"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 max-sm:hidden">
        <StarIcon aria-hidden className="size-5.5 fill-primary text-primary" />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <h2 className="font-semibold tracking-tight">
          Pro is free for you for {PRO_TRIAL_DAYS} days
        </h2>
        <p className="text-sm text-muted-foreground">
          Unlimited workflows, {PRO_SCHEDULE_LIMIT} schedules and{" "}
          {PRO_RUN_HISTORY_DAYS} days of run history. One click, no card, no
          bill.
        </p>
      </div>
      <Button
        className="shrink-0"
        disabled={isPending || isSuccess}
        onClick={() => mutate()}
      >
        {isPending && <Loader2Icon aria-hidden className="animate-spin" />}
        {TRY_PRO_LABEL}
      </Button>
    </section>
  );
};
