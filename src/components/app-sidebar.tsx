"use client";

import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { CommandSearch } from "@/components/app-shell/command-search";
import { NAV_ITEMS } from "@/components/app-shell/nav-items";
import { PlanUsage } from "@/components/app-shell/plan-usage";
import {
  RecentSkeleton,
  RecentWorkflows,
} from "@/components/app-shell/recent-workflows";
import { BrandMark } from "@/components/brand-mark";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  AccountMenu,
  AccountMenuView,
} from "@/features/account/components/account-menu";

const itemClassName =
  "h-9 justify-start gap-2.5 rounded-md px-2.5 text-[13px] group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0!";

const isCurrent = (pathname: string, url: string) =>
  pathname === url || pathname.startsWith(`${url}/`);

export const AppSidebar = () => {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const closeOnMobile = () => setOpenMobile(false);

  return (
    <Sidebar collapsible="icon" className="overflow-hidden">
      <SidebarHeader className="gap-3 px-2 pt-3 pb-2 group-data-[collapsible=icon]:px-1.5">
        <SidebarMenu className="flex-row items-center gap-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-start">
          <SidebarMenuItem className="min-w-0 flex-1 group-data-[collapsible=icon]:flex-none">
            <SidebarMenuButton
              asChild
              tooltip="M9M"
              className="h-9 justify-start gap-2 px-2 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0!"
            >
              <Link href="/home" aria-label="M9M home" onClick={closeOnMobile}>
                <BrandMark className="size-6" />
                <span className="text-[15px] font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
                  M9M
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem className="max-md:hidden">
            <SidebarTrigger className="size-8 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-white" />
          </SidebarMenuItem>
        </SidebarMenu>
        <CommandSearch />
      </SidebarHeader>
      <SidebarContent className="gap-0 overflow-x-hidden overflow-y-auto px-2 group-data-[collapsible=icon]:px-1.5">
        <SidebarGroup className="px-0 pt-1 pb-0">
          <SidebarGroupContent>
            <nav aria-label="Main">
              <SidebarMenu className="gap-1">
                {NAV_ITEMS.map(({ title, url, icon: Icon }) => {
                  const isActive = isCurrent(pathname, url);

                  return (
                    <SidebarMenuItem key={url}>
                      <SidebarMenuButton
                        tooltip={title}
                        isActive={isActive}
                        asChild
                        className={itemClassName}
                      >
                        <Link
                          href={url}
                          aria-label={title}
                          aria-current={isActive ? "page" : undefined}
                          onClick={closeOnMobile}
                        >
                          <Icon className="size-4" />
                          <span className="group-data-[collapsible=icon]:hidden">
                            {title}
                          </span>
                        </Link>
                      </SidebarMenuButton>
                      {url === "/workflows" && (
                        <SidebarMenuAction
                          asChild
                          className="top-1.5! size-6 text-sidebar-foreground/70 after:-inset-1"
                        >
                          <Link
                            href="/templates"
                            title="New workflow"
                            aria-label="New workflow"
                            onClick={closeOnMobile}
                          >
                            <PlusIcon aria-hidden />
                          </Link>
                        </SidebarMenuAction>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
        <ErrorBoundary fallback={null}>
          <Suspense fallback={<RecentSkeleton />}>
            <RecentWorkflows />
          </Suspense>
        </ErrorBoundary>
      </SidebarContent>
      <SidebarFooter className="px-2 pb-3 group-data-[collapsible=icon]:px-1.5">
        <ErrorBoundary fallback={null}>
          <Suspense fallback={null}>
            <PlanUsage />
          </Suspense>
        </ErrorBoundary>
        <ErrorBoundary fallback={<AccountMenuView />}>
          <Suspense fallback={<AccountMenuView />}>
            <AccountMenu />
          </Suspense>
        </ErrorBoundary>
      </SidebarFooter>
    </Sidebar>
  );
};
