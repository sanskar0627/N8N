"use client";

import {
  ArrowRightIcon,
  CheckIcon,
  FileUpIcon,
  KeyIcon,
  Loader2Icon,
  PlusIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type React from "react";
import { Fragment, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NodeIcon } from "@/features/editor/components/node-icon";
import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import {
  type ImportResult,
  useImportWorkflows,
} from "../hooks/use-workflow-files";
import {
  useCreateFromTemplate,
  useCreateWorkflow,
} from "../hooks/use-workflows";
import {
  getTemplateGroups,
  getTemplateIcons,
  getTemplateNeeds,
  type WorkflowTemplate,
} from "../templates";

const SCRATCH = "scratch";
const FROM_FILE = "file";
const TEMPLATE_GROUPS = getTemplateGroups();

const countWorkflows = (count: number) =>
  `${count} ${count === 1 ? "workflow" : "workflows"}`;

const useStartWorkflow = (onImported?: () => void) => {
  const router = useRouter();
  const blank = useCreateWorkflow();
  const fromTemplate = useCreateFromTemplate();
  const fromFiles = useImportWorkflows();
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const { handleError, modal } = useUpgradeModal();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const isBusy = useRef(false);

  const start = (templateId: string) => {
    if (isBusy.current) return;
    isBusy.current = true;
    setPendingId(templateId);

    const callbacks = {
      onSuccess: ({ id }: { id: string }) => router.push(`/workflows/${id}`),
      onError: (error: unknown) => {
        isBusy.current = false;
        setPendingId(null);
        handleError(error);
      },
    };
    if (templateId === SCRATCH) blank.mutate(undefined, callbacks);
    else fromTemplate.mutate({ templateId }, callbacks);
  };

  const importFiles = async (files: File[]) => {
    if (isBusy.current || files.length === 0) return;
    isBusy.current = true;
    setPendingId(FROM_FILE);
    setImportResult(null);

    const result = await fromFiles.mutateAsync(files);
    const { added, problems, limitError } = result;
    if (problems.length === 0 && added.length === 1) {
      router.push(`/workflows/${added[0].id}`);
      return;
    }

    isBusy.current = false;
    setPendingId(null);
    if (added.length > 0) {
      toast.success(`Added ${countWorkflows(added.length)}`, {
        description:
          problems.length > 0
            ? `Not added: ${problems.map(({ fileName }) => fileName).join(", ")}`
            : undefined,
      });
    }
    if (problems.length === 0) {
      onImported?.();
      return;
    }
    setImportResult(result);
    handleError(limitError);
  };

  return { start, importFiles, importResult, pendingId, modal };
};

const ImportProblems = ({ added, problems }: ImportResult) => (
  <section
    role="alert"
    className="flex gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm sm:p-4"
  >
    <TriangleAlertIcon
      aria-hidden
      className="mt-0.5 size-4 shrink-0 text-amber-600"
    />
    <div className="min-w-0 space-y-1.5">
      <p className="font-medium">
        {added.length > 0
          ? `Added ${countWorkflows(added.length)}. ${problems.length} could not be added:`
          : `${problems.length === 1 ? "This file" : "These files"} could not be added:`}
      </p>
      <ul className="space-y-1">
        {problems.map(({ fileName, message }, index) => (
          <li key={`${fileName}-${index.toString()}`} className="break-words">
            <span className="font-medium">{fileName}</span>
            <span className="block text-muted-foreground">{message}</span>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

const FilePicker = ({
  isPending,
  isDisabled,
  onFiles,
}: {
  isPending: boolean;
  isDisabled: boolean;
  onFiles: (files: File[]) => void;
}) => {
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        multiple
        hidden
        aria-label="Workflow files"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          onFiles(files);
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isDisabled}
        aria-busy={isPending}
        onClick={() => input.current?.click()}
      >
        {isPending ? (
          <Loader2Icon aria-hidden className="animate-spin" />
        ) : (
          <FileUpIcon aria-hidden />
        )}
        Import from file
      </Button>
    </>
  );
};

const formatNeeds = (needs: string[]) =>
  needs.length < 2
    ? needs.join("")
    : `${needs.slice(0, -1).join(", ")} and ${needs.at(-1)}`;

const TemplateIcons = ({ template }: { template: WorkflowTemplate }) => (
  <span className="flex items-center gap-1">
    {getTemplateIcons(template).map(({ id, icon, label }, index) => (
      <Fragment key={id}>
        {index > 0 && (
          <ArrowRightIcon
            aria-hidden
            className="size-3 text-muted-foreground/60"
          />
        )}
        <span
          title={label}
          className="flex size-7 items-center justify-center rounded-md border bg-card"
        >
          <NodeIcon icon={icon} size={16} />
        </span>
      </Fragment>
    ))}
  </span>
);

const TemplateNeeds = ({ needs }: { needs: string[] }) =>
  needs.length > 0 ? (
    <>
      <KeyIcon aria-hidden className="mt-0.5 size-3 shrink-0" />
      Needs {formatNeeds(needs)}
    </>
  ) : (
    <span className="flex items-center gap-1.5 text-emerald-700">
      <CheckIcon aria-hidden className="size-3 stroke-3" />
      Works right away
    </span>
  );

const Tile = ({
  icons,
  title,
  text,
  note,
  isPending,
  isDisabled,
  onClick,
}: {
  icons: React.ReactNode;
  title: string;
  text: string;
  note: React.ReactNode;
  isPending: boolean;
  isDisabled: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={isDisabled}
    aria-busy={isPending}
    className="flex h-full w-full flex-col items-start gap-2.5 rounded-lg border bg-background p-3 sm:gap-3 sm:p-4 text-left outline-none transition-colors duration-150 hover:border-primary/50 hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:not-aria-busy:opacity-50"
  >
    <span className="flex w-full items-center justify-between">
      {icons}
      {isPending && (
        <Loader2Icon
          aria-hidden
          className="size-4 animate-spin text-muted-foreground"
        />
      )}
    </span>
    <span className="space-y-0.5">
      <span className="block text-sm font-medium">{title}</span>
      <span className="block text-sm text-muted-foreground max-sm:sr-only">
        {text}
      </span>
    </span>
    <span className="mt-auto flex items-start gap-1.5 text-xs text-muted-foreground">
      {note}
    </span>
  </button>
);

export const TemplateGrid = ({ onImported }: { onImported?: () => void }) => {
  const { start, importFiles, importResult, pendingId, modal } =
    useStartWorkflow(onImported);
  const isDisabled = pendingId !== null;

  return (
    <>
      {modal}
      <div className="space-y-6">
        {importResult && <ImportProblems {...importResult} />}
        {TEMPLATE_GROUPS.map(({ title, templates }, index) => (
          <section key={title} aria-label={title} className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium text-muted-foreground">
                {title}
              </h3>
              {index === 0 && (
                <FilePicker
                  isPending={pendingId === FROM_FILE}
                  isDisabled={isDisabled}
                  onFiles={importFiles}
                />
              )}
            </div>
            <ul className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
              {index === 0 && (
                <li>
                  <Tile
                    icons={
                      <span className="flex size-7 items-center justify-center rounded-md border border-dashed border-gray-400 text-muted-foreground">
                        <PlusIcon aria-hidden className="size-4" />
                      </span>
                    }
                    title="Start from scratch"
                    text="Open an empty workflow and add your own steps."
                    note="You choose every step"
                    isPending={pendingId === SCRATCH}
                    isDisabled={isDisabled}
                    onClick={() => start(SCRATCH)}
                  />
                </li>
              )}
              {templates.map((template) => (
                <li key={template.id}>
                  <Tile
                    icons={<TemplateIcons template={template} />}
                    title={template.name}
                    text={template.benefit}
                    note={<TemplateNeeds needs={getTemplateNeeds(template)} />}
                    isPending={pendingId === template.id}
                    isDisabled={isDisabled}
                    onClick={() => start(template.id)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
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
    <DialogContent className="flex max-h-[90dvh] flex-col gap-0 p-0 motion-reduce:animate-none! sm:max-w-[min(56rem,calc(100%-2rem))]">
      <DialogHeader className="border-b px-5 py-4 pr-12 text-left sm:px-6">
        <DialogTitle>New workflow</DialogTitle>
        <DialogDescription>
          Pick a ready-made one and change what you like, or start empty.
        </DialogDescription>
      </DialogHeader>
      <div className="min-h-0 overflow-y-auto p-5 sm:p-6">
        <TemplateGrid onImported={() => onOpenChange(false)} />
      </div>
    </DialogContent>
  </Dialog>
);
