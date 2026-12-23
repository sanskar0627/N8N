"use client";

import { SearchIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const loadCommandMenu = () => import("./command-menu");
const CommandMenu = dynamic(
  () => loadCommandMenu().then((module) => module.CommandMenu),
  { ssr: false },
);

const isMac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);
const noSubscription = () => () => {};

const hasOtherDialog = () =>
  document.querySelector(
    "[role=dialog]:not([data-command-menu]), [role=alertdialog]",
  ) !== null;

const OPEN_EVENT = "m9m:open-search";

export const CommandMenuHost = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isWanted, setIsWanted] = useState(false);

  useEffect(() => {
    const open = () => {
      setIsWanted(true);
      setIsOpen(true);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      const isModified = isMac()
        ? event.metaKey && !event.ctrlKey
        : event.ctrlKey && !event.metaKey;
      if (
        event.key.toLowerCase() !== "k" ||
        !isModified ||
        event.shiftKey ||
        event.altKey ||
        event.repeat ||
        event.defaultPrevented ||
        hasOtherDialog()
      ) {
        return;
      }
      event.preventDefault();
      setIsWanted(true);
      setIsOpen((current) => !current);
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener(OPEN_EVENT, open);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(OPEN_EVENT, open);
    };
  }, []);

  return isWanted ? (
    <Suspense fallback={null}>
      <CommandMenu open={isOpen} onOpenChange={setIsOpen} />
    </Suspense>
  ) : null;
};

export const CommandSearch = () => {
  const { isMobile, setOpenMobile } = useSidebar();
  const usesCommandKey = useSyncExternalStore(
    noSubscription,
    isMac,
    () => false,
  );

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          tooltip="Search"
          aria-label="Search and jump to"
          aria-keyshortcuts="Control+K Meta+K"
          onPointerEnter={() => void loadCommandMenu()}
          onClick={() => {
            if (isMobile) setOpenMobile(false);
            window.dispatchEvent(new Event(OPEN_EVENT));
          }}
          className="h-9 gap-2.5 border border-sidebar-border bg-sidebar-accent/40 px-2.5 text-[13px] text-sidebar-foreground/75 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0!"
        >
          <SearchIcon aria-hidden className="size-4" />
          <span className="flex-1 group-data-[collapsible=icon]:hidden">
            Search
          </span>
          <kbd
            aria-hidden
            className="w-10 text-right font-sans text-[11px] text-sidebar-foreground/50 group-data-[collapsible=icon]:hidden pointer-coarse:hidden"
          >
            {usesCommandKey ? "⌘ K" : "Ctrl K"}
          </kbd>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
};
