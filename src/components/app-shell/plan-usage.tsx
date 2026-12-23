"use client";

import { Loader2Icon, StarIcon } from "lucide-react";
import Link from "next/link";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { FREE_SCHEDULE_LIMIT, FREE_WORKFLOW_LIMIT } from "@/config/constants";
import { useShell } from "@/features/account/hooks/use-shell";
import { useBillingCheckout } from "@/features/subscriptions/hooks/use-billing";
import { useHasActiveSubscription } from "@/features/subscriptions/hooks/use-subscription";
import { cn } from "@/lib/utils";

const UsageRow = ({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number;
}) => {
  const isFull = used >= limit;

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px] leading-4 text-sidebar-foreground/75">
        <dt>{label}</dt>
        <dd className={cn("tabular-nums", isFull && "text-amber-300")}>
          {used} of {limit}
        </dd>
      </div>
      <div
        aria-hidden
        className="h-1 overflow-hidden rounded-full bg-sidebar-border"
      >
        <div
          className={cn(
            "h-full rounded-full",
            isFull ? "bg-amber-400" : "bg-sidebar-foreground/60",
          )}
          style={{ width: `${Math.min(100, (used / limit) * 100)}%` }}
        />
      </div>
    </div>
  );
};

export const PlanUsage = () => {
  const { workflowCount, activeScheduleCount } = useShell();
  const { isFreePlan } = useHasActiveSubscription();
  const { setOpenMobile } = useSidebar();
  const checkout = useBillingCheckout();
  if (!isFreePlan) return null;

  const Icon = checkout.isPending ? Loader2Icon : StarIcon;

  return (
    <>
      <section
        aria-label="Plan usage"
        className="mb-1 space-y-2.5 rounded-lg border border-sidebar-border p-2.5 group-data-[collapsible=icon]:hidden"
      >
        <div className="flex items-center justify-between">
          <Link
            href="/settings/plan"
            onClick={() => setOpenMobile(false)}
            className="rounded-sm text-xs font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            Free plan
          </Link>
          <button
            type="button"
            disabled={checkout.isPending}
            onClick={() => checkout.mutate()}
            className="rounded-sm text-xs font-medium text-sidebar-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-sidebar-ring disabled:opacity-60"
          >
            {checkout.isPending ? "Opening..." : "Upgrade"}
          </button>
        </div>
        <dl className="space-y-2">
          <UsageRow
            label="Workflows"
            used={workflowCount}
            limit={FREE_WORKFLOW_LIMIT}
          />
          <UsageRow
            label="Active schedules"
            used={activeScheduleCount}
            limit={FREE_SCHEDULE_LIMIT}
          />
        </dl>
      </section>
      <SidebarMenu className="hidden group-data-[collapsible=icon]:flex">
        <SidebarMenuItem>
          <SidebarMenuButton
            tooltip="Upgrade to Pro"
            aria-label="Upgrade to Pro"
            disabled={checkout.isPending}
            onClick={() => checkout.mutate()}
            className="size-8! justify-center p-0! text-sidebar-primary hover:text-sidebar-primary"
          >
            <Icon
              className={cn("size-4", checkout.isPending && "animate-spin")}
            />
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </>
  );
};
