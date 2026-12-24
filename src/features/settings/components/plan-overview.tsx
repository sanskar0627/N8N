"use client";

import { CheckIcon, StarIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  FREE_RUN_HISTORY_DAYS,
  FREE_SCHEDULE_LIMIT,
  FREE_WORKFLOW_LIMIT,
  PRO_RUN_HISTORY_DAYS,
  PRO_SCHEDULE_LIMIT,
  PRO_TRIAL_DAYS,
} from "@/config/constants";
import { useBillingPortal } from "@/features/subscriptions/hooks/use-billing";
import { useGetPro } from "@/features/subscriptions/hooks/use-get-pro";
import {
  useHasActiveSubscription,
  useSubscription,
} from "@/features/subscriptions/hooks/use-subscription";
import { cn } from "@/lib/utils";
import { PendingButton } from "./pending-button";
import { SettingCard } from "./setting-card";

type Usage = { workflowCount: number; activeScheduleCount: number };

const PLANS = [
  {
    id: "free",
    name: "Free",
    features: [
      `${FREE_WORKFLOW_LIMIT} workflows`,
      `${FREE_SCHEDULE_LIMIT} schedules or RSS feeds on at once`,
      `${FREE_RUN_HISTORY_DAYS} days of run history`,
    ],
  },
  {
    id: "pro",
    name: "Pro",
    features: [
      "Unlimited workflows",
      `${PRO_SCHEDULE_LIMIT} schedules or RSS feeds on at once`,
      `${PRO_RUN_HISTORY_DAYS} days of run history`,
    ],
  },
] as const;

const UsageBar = ({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number | null;
}) => {
  const isFull = limit !== null && used >= limit;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <dt>{label}</dt>
        <dd
          className={cn(
            "text-muted-foreground tabular-nums",
            isFull && "font-medium text-amber-700",
          )}
        >
          {limit === null ? `${used}, no limit` : `${used} of ${limit}`}
        </dd>
      </div>
      {limit !== null && (
        <div
          aria-hidden
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className={cn(
              "h-full rounded-full",
              isFull ? "bg-amber-500" : "bg-primary",
            )}
            style={{ width: `${Math.min(100, (used / limit) * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
};

const formatDay = (value: Date | string) =>
  new Date(value).toLocaleDateString(undefined, { dateStyle: "long" });

const useRenewal = () => {
  const { subscription } = useHasActiveSubscription();
  if (!subscription?.currentPeriodEnd) return null;
  const day = formatDay(subscription.currentPeriodEnd);
  return subscription.cancelAtPeriodEnd
    ? `Cancelled. Pro stays on until ${day}.`
    : `Renews on ${day}.`;
};

export const PlanOverview = ({ usage }: { usage: Usage }) => {
  const { isPro, isFreePlan, hasIncludedPro, trialEndsAt, isLoading } =
    useHasActiveSubscription();
  const { refetch, isFetching } = useSubscription();
  const { getPro, isFree, isPending, label } = useGetPro();
  const portal = useBillingPortal();
  const renewal = useRenewal();
  const isKnown = isPro || isFreePlan;

  const upgradeButton = (
    <PendingButton isPending={isPending} onClick={() => getPro()}>
      <StarIcon aria-hidden />
      {label}
    </PendingButton>
  );

  const describePlan = (): ReactNode => {
    if (hasIncludedPro) return "Pro is included with this account.";
    if (trialEndsAt) {
      return `Free until ${formatDay(trialEndsAt)}. No bill comes after that. You go back to the free plan and keep your workflows, but schedules over ${FREE_SCHEDULE_LIMIT} pause and runs older than ${FREE_RUN_HISTORY_DAYS} days are deleted.`;
    }
    if (isPro) return renewal ?? "Your plan is active.";
    if (isFree) {
      return `Free, for as long as you like. You can also try Pro for ${PRO_TRIAL_DAYS} days, with no card and nothing to cancel.`;
    }
    if (isFreePlan) return "Free, for as long as you like.";
    return "We couldn't check your plan right now.";
  };

  const getAction = () => {
    if (hasIncludedPro || trialEndsAt) return null;
    if (isPro) {
      return (
        <PendingButton
          variant="outline"
          isPending={portal.isPending}
          onClick={() => portal.mutate()}
        >
          Manage billing
        </PendingButton>
      );
    }
    if (isFreePlan) return upgradeButton;
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={isFetching}
        onClick={() => refetch()}
      >
        Try again
      </Button>
    );
  };

  if (isLoading) {
    return (
      <div aria-busy="true" className="space-y-5">
        <span className="sr-only">Checking your plan</span>
        <Skeleton className="h-48 rounded-lg" />
        <Skeleton className="h-52 rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SettingCard
        title={
          hasIncludedPro
            ? "Pro, included"
            : isPro
              ? trialEndsAt
                ? "Pro, free for now"
                : "Pro plan"
              : isFreePlan
                ? "Free plan"
                : "Your plan"
        }
        description={describePlan()}
        action={getAction()}
      >
        <dl className="grid gap-5 sm:grid-cols-2 sm:gap-8">
          <UsageBar
            label="Workflows"
            used={usage.workflowCount}
            limit={isFreePlan ? FREE_WORKFLOW_LIMIT : null}
          />
          <UsageBar
            label="Schedules and feeds on"
            used={usage.activeScheduleCount}
            limit={isFreePlan ? FREE_SCHEDULE_LIMIT : PRO_SCHEDULE_LIMIT}
          />
        </dl>
        {isFreePlan && (
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0 text-muted-foreground"
            disabled={portal.isPending}
            onClick={() => portal.mutate()}
          >
            {portal.isPending ? "Opening..." : "Past payments and receipts"}
          </Button>
        )}
      </SettingCard>
      {!hasIncludedPro && (
        <SettingCard title="Compare plans">
          <div className="grid gap-3 sm:grid-cols-2">
            {PLANS.map(({ id, name, features }) => {
              const isCurrent = isKnown && (id === "pro") === isPro;
              return (
                <section
                  key={id}
                  aria-label={`${name} plan`}
                  className={cn(
                    "space-y-3 rounded-lg border p-4",
                    isCurrent && "border-primary/50 bg-primary/3",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium">{name}</h3>
                    {isCurrent && (
                      <span className="text-xs text-muted-foreground">
                        Your plan
                      </span>
                    )}
                  </div>
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    {features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <CheckIcon
                          aria-hidden
                          className="mt-0.5 size-4 shrink-0 text-emerald-600"
                        />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          {isFreePlan && !isFree && (
            <p className="text-xs text-muted-foreground">
              Checkout runs in test mode, so you won't be charged.
            </p>
          )}
        </SettingCard>
      )}
    </div>
  );
};
