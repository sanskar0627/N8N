"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useShell } from "@/features/account/hooks/use-shell";
import type { ExecutionStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

const STATUS: Record<ExecutionStatus, { text: string; dot: string }> = {
  SUCCESS: { text: "last run succeeded", dot: "bg-emerald-400" },
  FAILED: { text: "last run failed", dot: "bg-red-400" },
  RUNNING: {
    text: "running now",
    dot: "bg-sky-400 motion-safe:animate-pulse",
  },
};

const NEVER_RUN = {
  text: "no runs yet",
  dot: "border border-sidebar-foreground/40",
};

const RecentFrame = ({ children }: { children: React.ReactNode }) => (
  <SidebarGroup className="px-0 pt-3 group-data-[collapsible=icon]:hidden">
    <SidebarGroupLabel className="h-7 px-2.5 text-xs text-sidebar-foreground/60">
      Recent
    </SidebarGroupLabel>
    <SidebarGroupContent>
      <SidebarMenu className="gap-0.5">{children}</SidebarMenu>
    </SidebarGroupContent>
  </SidebarGroup>
);

export const RecentWorkflows = () => {
  const { recent } = useShell();
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  if (recent.length === 0) return null;

  return (
    <nav aria-label="Recent workflows">
      <RecentFrame>
        {recent.map(({ id, name, status }) => {
          const href = `/workflows/${id}`;
          const isActive = pathname === href;
          const { text, dot } = status ? STATUS[status] : NEVER_RUN;

          return (
            <SidebarMenuItem key={id}>
              <SidebarMenuButton
                asChild
                isActive={isActive}
                className="h-8 gap-2.5 px-2.5 text-[13px] pointer-coarse:h-9"
              >
                <Link
                  href={href}
                  title={`${name}, ${text}`}
                  prefetch={false}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setOpenMobile(false)}
                >
                  <span className="flex w-4 shrink-0 justify-center">
                    <span
                      aria-hidden
                      className={cn("size-1.5 rounded-full", dot)}
                    />
                  </span>
                  <span className="truncate">{name}</span>
                  <span className="sr-only">, {text}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </RecentFrame>
    </nav>
  );
};

export const RecentSkeleton = () => (
  <div aria-hidden>
    <RecentFrame>
      {["w-32", "w-24", "w-28"].map((width) => (
        <li key={width} className="flex h-8 items-center gap-2.5 px-2.5">
          <span className="flex w-4 justify-center">
            <span className="size-1.5 rounded-full bg-sidebar-accent" />
          </span>
          <span className={cn("h-2.5 rounded bg-sidebar-accent", width)} />
        </li>
      ))}
    </RecentFrame>
  </div>
);
