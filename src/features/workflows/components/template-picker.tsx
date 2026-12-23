"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TemplateGroupId } from "../template-groups";
import { getTemplateSummaries } from "../templates";
import { TemplateBrowser } from "./template-browser";

const TEMPLATES = getTemplateSummaries();

export const TemplateGrid = ({ onImported }: { onImported?: () => void }) => {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<TemplateGroupId | null>(null);

  return (
    <TemplateBrowser
      templates={TEMPLATES}
      search={search}
      onSearchChange={setSearch}
      group={group}
      onGroupChange={setGroup}
      headingLevel="h3"
      onImported={onImported}
    />
  );
};

export const TemplateDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="flex h-[90dvh] flex-col gap-0 p-0 motion-reduce:animate-none! sm:h-[min(90dvh,46rem)] sm:max-w-[min(60rem,calc(100%-2rem))]">
      <DialogHeader className="border-b px-5 py-4 pr-12 text-left sm:px-6">
        <DialogTitle>New workflow</DialogTitle>
        <DialogDescription>
          Pick a ready-made one and change what you like, or start empty.
        </DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
        <TemplateGrid onImported={() => onOpenChange(false)} />
      </div>
    </DialogContent>
  </Dialog>
);
