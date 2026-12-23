"use client";

import {
  CreditCardIcon,
  FolderOpenIcon,
  HistoryIcon,
  KeyIcon,
  Loader2Icon,
  LogOutIcon,
  type LucideIcon,
  StarIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BrandMark } from "@/components/brand-mark";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { loginPath } from "@/features/auth/lib/return-path";
import {
  useBillingCheckout,
  useBillingPortal,
} from "@/features/subscriptions/hooks/use-billing";
import { useHasActiveSubscription } from "@/features/subscriptions/hooks/use-subscription";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const menuItems = [
  {
    title: "Workflows",
    icon: FolderOpenIcon,
    url: "/workflows",
  },
  {
    title: "Credentials",
    icon: KeyIcon,
    url: "/credentials",
  },
  {
    title: "Runs",
    icon: HistoryIcon,
    url: "/executions",
  },
];

const itemClassName =
  "h-9 justify-start gap-2.5 rounded-md px-2.5 text-[13px] group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0!";

interface FooterButtonProps {
  label: string;
  icon: LucideIcon;
  isPending: boolean;
  onClick: () => void;
  className?: string;
}

const FooterButton = ({
  label,
  icon,
  isPending,
  onClick,
  className,
}: FooterButtonProps) => {
  const Icon = isPending ? Loader2Icon : icon;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={label}
        aria-label={label}
        className={cn(itemClassName, className)}
        disabled={isPending}
        onClick={onClick}
      >
        <Icon className={cn("size-4", isPending && "animate-spin")} />
        <span className="group-data-[collapsible=icon]:hidden">{label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
};

const useReloadOnAccountChange = (userId: string | undefined) => {
  const lastUserId = useRef(userId);

  useEffect(() => {
    if (!userId) return;
    if (lastUserId.current && lastUserId.current !== userId) {
      window.location.assign("/workflows");
    }
    lastUserId.current = userId;
  }, [userId]);
};

export const AppSidebar = () => {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const { data: session } = authClient.useSession();
  const { isFreePlan, hasIncludedPro } = useHasActiveSubscription();
  const billingPortal = useBillingPortal();
  const billingCheckout = useBillingCheckout();
  const [isSigningOut, setIsSigningOut] = useState(false);
  useReloadOnAccountChange(session?.user?.id);

  const closeOnMobile = () => setOpenMobile(false);

  const signOut = async () => {
    setIsSigningOut(true);
    const { error } = await authClient
      .signOut()
      .catch(() => ({ error: { status: 0 } }));

    if (error) {
      setIsSigningOut(false);
      toast.error("Couldn't sign you out. Try again.");
      return;
    }

    window.location.assign(loginPath());
  };

  return (
    <Sidebar collapsible="icon" className="overflow-hidden">
      <SidebarHeader className="px-2 py-3 group-data-[collapsible=icon]:px-1.5">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip="M9M"
              className="h-9 justify-start gap-2 px-2 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0!"
            >
              <Link
                href="/workflows"
                aria-label="M9M home"
                onClick={closeOnMobile}
              >
                <BrandMark className="size-6" />
                <span className="text-[15px] font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
                  M9M
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="overflow-hidden px-2 group-data-[collapsible=icon]:px-1.5">
        <SidebarGroup className="px-0 pt-1">
          <SidebarGroupContent>
            <nav aria-label="Main">
              <SidebarMenu className="gap-1">
                {menuItems.map((item) => {
                  const isActive =
                    pathname === item.url ||
                    pathname.startsWith(`${item.url}/`);

                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton
                        tooltip={item.title}
                        isActive={isActive}
                        asChild
                        className={itemClassName}
                      >
                        <Link
                          href={item.url}
                          aria-label={item.title}
                          aria-current={isActive ? "page" : undefined}
                          onClick={closeOnMobile}
                        >
                          <item.icon className="size-4" />
                          <span className="group-data-[collapsible=icon]:hidden">
                            {item.title}
                          </span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="overflow-hidden px-2 pb-3 group-data-[collapsible=icon]:px-1.5">
        <SidebarSeparator className="mx-0 mb-2 bg-sidebar-border" />
        <SidebarMenu className="gap-1">
          {isFreePlan && (
            <FooterButton
              label="Upgrade to Pro"
              icon={StarIcon}
              isPending={billingCheckout.isPending}
              onClick={() => billingCheckout.mutate()}
              className="text-sidebar-primary hover:text-sidebar-primary active:text-sidebar-primary"
            />
          )}
          {hasIncludedPro ? (
            <SidebarMenuItem
              title="Pro is included with this account"
              className="flex h-9 items-center gap-2.5 px-2.5 text-[13px] text-sidebar-foreground/80 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0"
            >
              <StarIcon aria-hidden className="size-4" />
              <span className="group-data-[collapsible=icon]:sr-only">
                Pro, included
              </span>
            </SidebarMenuItem>
          ) : (
            <FooterButton
              label="Billing"
              icon={CreditCardIcon}
              isPending={billingPortal.isPending}
              onClick={() => billingPortal.mutate()}
            />
          )}
          <FooterButton
            label="Sign out"
            icon={LogOutIcon}
            isPending={isSigningOut}
            onClick={signOut}
          />
        </SidebarMenu>
        <div
          title={session?.user?.email}
          className="mt-1 h-4 truncate px-2.5 text-[11px] text-sidebar-foreground/65 group-data-[collapsible=icon]:hidden"
        >
          {session?.user?.email}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
};
