"use client";

import { DownloadIcon, HistoryIcon, Loader2Icon, SaveIcon } from "lucide-react";
import Link from "next/link";
import { type KeyboardEvent, memo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
  useSuspenseWorkflow,
  useUpdateWorkflowName,
} from "@/features/workflows/hooks/use-workflows";
import { EditorHelp } from "./editor-help";

const MAX_NAME_LENGTH = 100;

export const EditorNameInput = ({ workflowId }: { workflowId: string }) => {
  const { data: workflow } = useSuspenseWorkflow(workflowId);
  const updateName = useUpdateWorkflowName();
  const [draft, setDraft] = useState<string | null>(null);
  const isDone = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const startEditing = () => {
    isDone.current = false;
    setDraft(workflow.name);
  };

  const finish = (shouldSave: boolean) => {
    if (isDone.current) return;
    isDone.current = true;
    const name = (draft ?? "").trim();
    setDraft(null);
    if (!shouldSave || name === workflow.name) return;
    if (!name) {
      toast.error("A workflow needs a name");
      return;
    }
    updateName.mutate({ id: workflowId, name });
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    finish(event.key === "Enter");
    requestAnimationFrame(() => buttonRef.current?.focus());
  };

  if (draft !== null) {
    return (
      <Input
        autoFocus
        aria-label="Workflow name"
        maxLength={MAX_NAME_LENGTH}
        value={draft}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={handleKeyDown}
        className="h-8 w-full max-w-72 min-w-0 px-2 text-base sm:text-sm"
      />
    );
  }

  const name = updateName.isPending ? updateName.variables.name : workflow.name;

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={startEditing}
      title="Rename workflow"
      className="min-w-0 truncate rounded-sm px-1 py-1 text-foreground outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {name}
    </button>
  );
};

const SaveStatus = ({
  isDirty,
  isSaving,
}: {
  isDirty: boolean;
  isSaving: boolean;
}) => {
  const label = isSaving ? "Saving..." : isDirty ? "Unsaved changes" : "Saved";
  return (
    <output className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      {isDirty && !isSaving && (
        <span aria-hidden className="size-2 rounded-full bg-amber-500" />
      )}
      <span className="max-lg:sr-only">{label}</span>
    </output>
  );
};

interface EditorHeaderProps {
  workflowId: string;
  isDirty: boolean;
  isSaving: boolean;
  onSave: () => void;
  onDownload: () => void;
}

export const EditorHeader = memo(
  ({
    workflowId,
    isDirty,
    isSaving,
    onSave,
    onDownload,
  }: EditorHeaderProps) => (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-3 md:px-4">
      <SidebarTrigger className="md:hidden" />
      <Breadcrumb className="min-w-0 flex-1">
        <BreadcrumbList className="flex-nowrap">
          <BreadcrumbItem className="max-sm:hidden">
            <BreadcrumbLink asChild>
              <Link href="/workflows">Workflows</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="max-sm:hidden" />
          <BreadcrumbItem className="min-w-0 flex-1">
            <EditorNameInput workflowId={workflowId} />
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <EditorHelp />
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        onClick={onDownload}
        aria-label="Download this workflow"
        title="Download as a file"
        className="max-sm:hidden"
      >
        <DownloadIcon aria-hidden />
      </Button>
      <SaveStatus isDirty={isDirty} isSaving={isSaving} />
      <Button size="sm" variant="ghost" asChild>
        <Link href={`/executions?workflowId=${workflowId}`}>
          <HistoryIcon aria-hidden className="size-4" />
          <span className="max-sm:sr-only">Runs</span>
        </Link>
      </Button>
      <Button
        size="sm"
        onClick={() => {
          if (isDirty && !isSaving) onSave();
        }}
        aria-disabled={!isDirty || isSaving}
        className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
        title="Save (Ctrl/Cmd+S)"
      >
        {isSaving ? (
          <Loader2Icon aria-hidden className="size-4 animate-spin" />
        ) : (
          <SaveIcon aria-hidden className="size-4" />
        )}
        Save
      </Button>
    </header>
  ),
);

EditorHeader.displayName = "EditorHeader";
