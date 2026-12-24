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
import { EntitySearch, NoResultsView } from "@/components/entity-components";
import { Button } from "@/components/ui/button";
import { NodeIcon } from "@/features/editor/components/node-icon";
import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import { cn } from "@/lib/utils";
import {
  type ImportResult,
  useImportWorkflows,
} from "../hooks/use-workflow-files";
import {
  useCreateFromTemplate,
  useCreateWorkflow,
} from "../hooks/use-workflows";
import {
  findTemplates,
  TEMPLATE_GROUPS,
  type TemplateGroupId,
  type TemplateSummary,
} from "../template-groups";

const SCRATCH = "scratch";
const FROM_FILE = "file";

const countWorkflows = (count: number) =>
  `${count} ${count === 1 ? "workflow" : "workflows"}`;

export const useStartWorkflow = (onImported?: () => void) => {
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

const MAX_ICONS = 5;

const TemplateIcons = ({ icons }: { icons: TemplateSummary["icons"] }) => {
  const shown =
    icons.length > MAX_ICONS ? icons.slice(0, MAX_ICONS - 1) : icons;

  return (
    <span className="@container block w-full min-w-0">
      <span className="flex items-center gap-1">
        <span className="sr-only">
          Steps: {icons.map(({ label }) => label).join(", ")}.
        </span>
        {shown.map(({ id, icon, label }, index) => (
          <Fragment key={id}>
            {index > 0 && (
              <ArrowRightIcon
                aria-hidden
                className="hidden size-3 shrink-0 text-muted-foreground/60 @min-[13.75rem]:block group-data-[size=lg]/card:@max-[16.25rem]:hidden"
              />
            )}
            <span
              title={label}
              className="flex size-7 shrink-0 items-center justify-center rounded-md border bg-card group-data-[size=lg]/card:size-9"
            >
              <NodeIcon icon={icon} size={17} />
            </span>
          </Fragment>
        ))}
        {icons.length > shown.length && (
          <span aria-hidden className="pl-1 text-xs text-muted-foreground">
            +{icons.length - shown.length}
          </span>
        )}
      </span>
    </span>
  );
};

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

type CardSize = "sm" | "lg";

const Tile = ({
  icons,
  title,
  text,
  note,
  size = "sm",
  isPending,
  isDisabled,
  onClick,
}: {
  icons: React.ReactNode;
  title: string;
  text: string;
  note: React.ReactNode;
  size?: CardSize;
  isPending: boolean;
  isDisabled: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    data-size={size}
    onClick={onClick}
    disabled={isDisabled}
    aria-busy={isPending}
    className="group/card flex h-full w-full flex-col items-start gap-2.5 rounded-lg border bg-background p-3 text-left outline-none transition-colors duration-150 hover:border-primary/50 hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:not-aria-busy:opacity-50 data-[size=lg]:gap-4 data-[size=lg]:p-4 sm:gap-3 sm:p-4 sm:data-[size=lg]:p-5"
  >
    <span className="flex w-full items-center justify-between gap-2">
      {icons}
      {isPending && (
        <Loader2Icon
          aria-hidden
          className="size-4 shrink-0 animate-spin text-muted-foreground"
        />
      )}
    </span>
    <span className="space-y-0.5 group-data-[size=lg]/card:space-y-1">
      <span className="block text-sm font-medium group-data-[size=lg]/card:text-[15px]">
        {title}
      </span>
      <span className="block text-sm text-muted-foreground group-data-[size=sm]/card:max-sm:sr-only">
        {text}
      </span>
    </span>
    <span className="mt-auto flex items-start gap-1.5 text-xs text-muted-foreground">
      {note}
    </span>
  </button>
);

const GRID = "grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3";

export const TemplateCards = ({
  templates,
  size,
  className,
}: {
  templates: readonly TemplateSummary[];
  size?: CardSize;
  className?: string;
}) => {
  const { start, pendingId, modal } = useStartWorkflow();

  return (
    <>
      {modal}
      <ul className={cn(GRID, className)}>
        {templates.map((template) => (
          <li key={template.id}>
            <Tile
              size={size}
              icons={<TemplateIcons icons={template.icons} />}
              title={template.name}
              text={template.benefit}
              note={<TemplateNeeds needs={template.needs} />}
              isPending={pendingId === template.id}
              isDisabled={pendingId !== null}
              onClick={() => start(template.id)}
            />
          </li>
        ))}
      </ul>
    </>
  );
};

const GroupFilter = ({
  value,
  onChange,
  counts,
}: {
  value: TemplateGroupId | null;
  onChange: (group: TemplateGroupId | null) => void;
  counts: Map<TemplateGroupId, number>;
}) => (
  <fieldset
    aria-label="Show templates"
    className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]"
  >
    {[{ id: null, label: "All" }, ...TEMPLATE_GROUPS]
      .filter(({ id }) => id === null || counts.has(id))
      .map(({ id, label }) => (
        <button
          key={label}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className="h-8 shrink-0 rounded-full border bg-background px-3 text-[13px] whitespace-nowrap text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background pointer-coarse:h-9"
        >
          {label}
        </button>
      ))}
  </fieldset>
);

export type TemplateBrowserProps = {
  templates: readonly TemplateSummary[];
  search: string;
  onSearchChange: (search: string) => void;
  group: TemplateGroupId | null;
  onGroupChange: (group: TemplateGroupId | null) => void;
  size?: CardSize;
  headingLevel?: "h2" | "h3";
  onImported?: () => void;
};

export const TemplateBrowser = ({
  templates,
  search,
  onSearchChange,
  group,
  onGroupChange,
  size,
  headingLevel: Heading = "h2",
  onImported,
}: TemplateBrowserProps) => {
  const { start, importFiles, importResult, pendingId, modal } =
    useStartWorkflow(onImported);
  const isDisabled = pendingId !== null;
  const found = findTemplates(templates, { search, group });
  const counts = new Map(templates.map((template) => [template.group, 1]));
  const hasScratch = !search.trim() && !group;
  const sections = TEMPLATE_GROUPS.map((entry) => ({
    ...entry,
    templates: found.filter((template) => template.group === entry.id),
  })).filter((entry) => entry.templates.length > 0);

  return (
    <>
      {modal}
      <div className="space-y-5">
        <div
          className={cn(
            "flex flex-col gap-2.5",
            size === "lg" &&
              "lg:flex-row-reverse lg:items-center lg:justify-between",
          )}
        >
          <div className="flex shrink-0 items-center gap-2">
            <EntitySearch
              value={search}
              onChange={onSearchChange}
              placeholder="Search templates"
            />
            <FilePicker
              isPending={pendingId === FROM_FILE}
              isDisabled={isDisabled}
              onFiles={importFiles}
            />
          </div>
          <GroupFilter value={group} onChange={onGroupChange} counts={counts} />
        </div>
        {importResult && <ImportProblems {...importResult} />}
        <p aria-live="polite" className="sr-only">
          {(search || group) &&
            `${found.length} ${found.length === 1 ? "template" : "templates"} found`}
        </p>
        {found.length === 0 && (
          <NoResultsView
            title={
              search
                ? `No templates match "${search}"`
                : "No templates here yet"
            }
            clearLabel="Show all templates"
            onClear={() => {
              onSearchChange("");
              onGroupChange(null);
            }}
          />
        )}
        {sections.map(({ id, title, templates: entries }, index) => (
          <section key={id} aria-label={title} className="space-y-2.5">
            <Heading className="text-sm font-medium text-muted-foreground">
              {title}
            </Heading>
            <ul className={GRID}>
              {index === 0 && hasScratch && (
                <li>
                  <Tile
                    size={size}
                    icons={
                      <span className="flex size-7 items-center justify-center rounded-md border border-dashed border-gray-400 text-muted-foreground group-data-[size=lg]/card:size-9">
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
              {entries.map((template) => (
                <li key={template.id}>
                  <Tile
                    size={size}
                    icons={<TemplateIcons icons={template.icons} />}
                    title={template.name}
                    text={template.benefit}
                    note={<TemplateNeeds needs={template.needs} />}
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
