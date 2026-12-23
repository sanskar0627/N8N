"use client";

import {
  ChevronsUpDownIcon,
  CircleHelpIcon,
  CreditCardIcon,
  LogOutIcon,
  SettingsIcon,
  UserIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { loginPath } from "@/features/auth/lib/return-path";
import { useShell } from "../hooks/use-shell";
import { getChosenName } from "../lib/profile";
import { UserAvatar } from "./user-avatar";

const LINKS = [
  { href: "/settings", label: "Settings", icon: SettingsIcon },
  { href: "/settings/plan", label: "Plan and billing", icon: CreditCardIcon },
  { href: "/help", label: "Help", icon: CircleHelpIcon },
];

type User = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
};

const signOut = async () => {
  const { authClient } = await import("@/lib/auth-client");
  const { error } = await authClient.signOut();
  if (error) throw error;
};

const useReloadOnAccountChange = (userId: string) => {
  const lastUserId = useRef(userId);

  useEffect(() => {
    if (lastUserId.current !== userId) window.location.assign("/home");
    lastUserId.current = userId;
  }, [userId]);
};

export const AccountMenuView = ({ user }: { user?: User }) => {
  const { isMobile, setOpenMobile } = useSidebar();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const title = user ? getChosenName(user) || user.email : "Your account";

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut();
      window.location.assign(loginPath());
    } catch {
      setIsSigningOut(false);
      toast.error("Couldn't sign you out. Try again.");
    }
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              aria-label={`Account menu, ${title}`}
              className="h-11 gap-2.5 px-2 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0! data-[state=open]:bg-sidebar-accent"
            >
              {user ? (
                <UserAvatar user={user} />
              ) : (
                <UserIcon aria-hidden className="mx-1.5 size-4" />
              )}
              <span className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                <span className="block truncate text-[13px] leading-4 font-medium">
                  {title}
                </span>
                {user && title !== user.email && (
                  <span className="block truncate text-[11px] leading-4 text-sidebar-foreground/65">
                    {user.email}
                  </span>
                )}
              </span>
              <ChevronsUpDownIcon
                aria-hidden
                className="size-3.5! text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden"
              />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={isMobile ? "top" : "right"}
            align="end"
            sideOffset={8}
            className="w-60"
          >
            {user && (
              <>
                <DropdownMenuLabel className="font-normal">
                  <span className="block text-xs text-muted-foreground">
                    Signed in as
                  </span>
                  <span className="block truncate text-sm font-medium">
                    {user.email}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
              </>
            )}
            {LINKS.map(({ href, label, icon: Icon }) => (
              <DropdownMenuItem key={href} asChild>
                <Link href={href} onClick={() => setOpenMobile(false)}>
                  <Icon aria-hidden />
                  {label}
                </Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={isSigningOut}
              onSelect={(event) => {
                event.preventDefault();
                handleSignOut();
              }}
            >
              <LogOutIcon aria-hidden />
              {isSigningOut ? "Signing out..." : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
};

export const AccountMenu = () => {
  const { user } = useShell();
  useReloadOnAccountChange(user.id);
  return <AccountMenuView user={user} />;
};
