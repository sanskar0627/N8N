"use client";

import { ChevronsUpDownIcon, PencilIcon, SearchIcon } from "lucide-react";
import {
  type ComponentProps,
  useDeferredValue,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { ModelsState } from "../hooks/use-models";
import { findModel } from "../lib/model-ids";
import { filterGroups, groupModels } from "../lib/model-list";
import { getOptionId, ModelOptions, useModelOptions } from "./model-options";

interface ModelPickerProps
  extends Omit<ComponentProps<"button">, "value" | "onChange"> {
  value: string;
  onChange: (model: string) => void;
  list: ModelsState;
  isMixed: boolean;
}

export const ModelPicker = ({
  value,
  onChange,
  list,
  isMixed,
  className,
  ...props
}: ModelPickerProps) => {
  const [open, setOpen] = useState(false);
  const selected = findModel(list.models, value);

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="dialog"
          className={cn(
            "h-auto min-h-11 w-full justify-between px-3 py-1.5 text-left font-normal",
            className,
          )}
          {...props}
        >
          <span className="min-w-0">
            <span className="block truncate font-medium">
              {selected?.name ?? (value || "Choose a model")}
            </span>
            {selected && (
              <span className="block truncate font-mono text-xs text-muted-foreground">
                {value}
              </span>
            )}
          </span>
          <ChevronsUpDownIcon aria-hidden className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={8}
        aria-label="Choose a model"
        className="flex h-[min(26rem,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) min-w-72 flex-col overflow-hidden p-0 motion-reduce:animate-none!"
      >
        <ModelSearch
          value={value}
          list={list}
          isMixed={isMixed}
          onSelect={(model) => {
            onChange(model);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
};

const ModelSearch = ({
  value,
  list,
  isMixed,
  onSelect,
}: Pick<ModelPickerProps, "value" | "list" | "isMixed"> & {
  onSelect: (model: string) => void;
}) => {
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  const [isFreeOnly, setIsFreeOnly] = useState(false);
  const deferredSearch = useDeferredValue(search);

  const { models, suggested } = list;
  const groups = useMemo(
    () => groupModels(models, suggested, isMixed),
    [models, suggested, isMixed],
  );
  const shown = useMemo(
    () => filterGroups(groups, deferredSearch, isFreeOnly),
    [groups, deferredSearch, isFreeOnly],
  );
  const hasFree = models.some(({ isFree }) => isFree);
  const selectedId = findModel(models, value)?.id;
  const state = useModelOptions(shown, selectedId, listRef, onSelect);
  const count = state.options.length;

  const customId = search.trim();
  const canUseCustom =
    customId.length > 1 &&
    !/\s/.test(customId) &&
    !models.some(({ id }) => id === customId);

  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
        <SearchIcon aria-hidden className="size-4 shrink-0 opacity-50" />
        <input
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={
            count > 0 ? getOptionId(listId, state.activeIndex) : undefined
          }
          aria-label="Search models, or type a model ID"
          placeholder="Search, or type a model ID"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            state.reset();
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && count === 0 && canUseCustom) {
              event.preventDefault();
              onSelect(customId);
              return;
            }
            state.onKeyDown(event);
          }}
          className="h-full w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
        {hasFree && (
          <Button
            type="button"
            variant={isFreeOnly ? "secondary" : "ghost"}
            size="xs"
            aria-pressed={isFreeOnly}
            onClick={() => {
              setIsFreeOnly(!isFreeOnly);
              state.reset();
            }}
            className="pointer-coarse:h-9"
          >
            Free only
          </Button>
        )}
      </div>

      {count > 0 ? (
        <ModelOptions
          id={listId}
          state={state}
          selectedId={selectedId}
          listRef={listRef}
          onSelect={onSelect}
        />
      ) : (
        <p className="flex-1 px-4 py-6 text-center text-sm text-muted-foreground">
          {list.isLoading ? "Loading models..." : "No model matches."}
        </p>
      )}

      {canUseCustom && (
        <button
          type="button"
          onClick={() => onSelect(customId)}
          className="flex shrink-0 cursor-pointer items-center gap-2 border-t px-3 py-2.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent"
        >
          <PencilIcon
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 truncate">
            Use <span className="font-mono text-xs">{customId}</span> as the
            model ID
          </span>
        </button>
      )}

      <p
        aria-live="polite"
        className="shrink-0 border-t px-3 py-2 text-xs text-muted-foreground"
      >
        {list.isLoading
          ? "Loading the full list..."
          : (list.note ??
            (count > 0
              ? `${count} ${count === 1 ? "model" : "models"}`
              : `Search ${models.length} models by name or maker`))}
      </p>
    </>
  );
};
