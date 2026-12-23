"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CircleHelpIcon,
  PlusIcon,
  SettingsIcon,
  WorkflowIcon,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useRef } from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { NodeIcon } from "@/features/editor/components/node-icon";
import { SETTINGS_SECTIONS } from "@/features/settings/sections";
import { getTemplateSummaries } from "@/features/workflows/templates";
import { useTRPC } from "@/trpc/client";
import { NAV_ITEMS } from "./nav-items";

const TEMPLATES = getTemplateSummaries();

const LinkItem = ({
  href,
  value,
  keywords,
  icon,
  children,
  onDone,
}: {
  href: string;
  value: string;
  keywords?: string[];
  icon: ReactNode;
  children: ReactNode;
  onDone: () => void;
}) => {
  const link = useRef<HTMLAnchorElement>(null);

  return (
    <CommandItem
      value={value}
      keywords={keywords}
      onSelect={() => {
        link.current?.click();
        onDone();
      }}
      className="min-h-9 px-2.5"
    >
      {icon}
      <Link
        ref={link}
        href={href}
        prefetch={false}
        tabIndex={-1}
        className="pointer-events-none min-w-0 flex-1 truncate"
      >
        {children}
      </Link>
    </CommandItem>
  );
};

export const CommandMenu = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const trpc = useTRPC();
  const { data: workflows = [], isLoading } = useQuery(
    trpc.account.workflowNames.queryOptions(undefined, { enabled: open }),
  );
  const close = () => onOpenChange(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-command-menu
        showCloseButton={false}
        className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 motion-reduce:animate-none! sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Search and jump to</DialogTitle>
        <DialogDescription className="sr-only">
          Type to find a page, workflow or template, then press Enter.
        </DialogDescription>
        <Command
          loop
          className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group]]:px-2 **:data-[slot=command-input-wrapper]:h-12"
        >
          <CommandInput
            placeholder="Search workflows, templates and pages"
            className="h-12 text-base sm:text-sm"
          />
          <CommandList className="max-h-[min(60vh,26rem)] py-1">
            <CommandEmpty>
              {isLoading ? "Loading your workflows..." : "Nothing found."}
            </CommandEmpty>
            <CommandGroup heading="Go to">
              <LinkItem
                href="/templates"
                value="action new workflow"
                keywords={["New workflow", "create", "add", "start"]}
                icon={<PlusIcon aria-hidden />}
                onDone={close}
              >
                New workflow
              </LinkItem>
              {NAV_ITEMS.map(({ title, icon: Icon, url }) => (
                <LinkItem
                  key={url}
                  href={url}
                  value={`page ${title}`}
                  icon={<Icon aria-hidden />}
                  onDone={close}
                >
                  {title}
                </LinkItem>
              ))}
            </CommandGroup>
            {workflows.length > 0 && (
              <CommandGroup heading="Workflows">
                {workflows.map(({ id, name }) => (
                  <LinkItem
                    key={id}
                    href={`/workflows/${id}`}
                    value={`workflow ${id}`}
                    keywords={[name]}
                    icon={<WorkflowIcon aria-hidden />}
                    onDone={close}
                  >
                    {name}
                  </LinkItem>
                ))}
              </CommandGroup>
            )}
            <CommandGroup heading="Settings">
              {SETTINGS_SECTIONS.map(({ href, title, keywords }) => (
                <LinkItem
                  key={href}
                  href={href}
                  value={`settings ${title}`}
                  keywords={keywords}
                  icon={<SettingsIcon aria-hidden />}
                  onDone={close}
                >
                  {title}
                </LinkItem>
              ))}
              <LinkItem
                href="/help"
                value="help"
                keywords={["support", "how", "contact"]}
                icon={<CircleHelpIcon aria-hidden />}
                onDone={close}
              >
                Help
              </LinkItem>
            </CommandGroup>
            <CommandGroup heading="Templates">
              {TEMPLATES.map(({ id, name, benefit, icons }) => (
                <LinkItem
                  key={id}
                  href={`/templates?search=${encodeURIComponent(name)}`}
                  value={`template ${id}`}
                  keywords={[name, benefit]}
                  icon={
                    <NodeIcon
                      icon={(icons.at(-1) ?? icons[0]).icon}
                      size={16}
                    />
                  }
                  onDone={close}
                >
                  {name}
                </LinkItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
};
