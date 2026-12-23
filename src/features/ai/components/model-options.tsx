"use client";

import { CheckIcon } from "lucide-react";
import {
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatContext, type ModelGroup } from "../lib/model-list";
import type { AiModel } from "../providers";

const HEADING_HEIGHT = 32;
const OPTION_HEIGHT = 52;
const OVERSCAN = 260;
const PAGE = 6;

type Row = { top: number } & (
  | { kind: "heading"; label: string }
  | { kind: "option"; model: AiModel; index: number }
);

const layOut = (groups: readonly ModelGroup[]) => {
  const rows: Row[] = [];
  const options: Extract<Row, { kind: "option" }>[] = [];
  let top = 0;
  for (const { label, models } of groups) {
    rows.push({ kind: "heading", label, top });
    top += HEADING_HEIGHT;
    for (const model of models) {
      const row = {
        kind: "option" as const,
        model,
        index: options.length,
        top,
      };
      rows.push(row);
      options.push(row);
      top += OPTION_HEIGHT;
    }
  }
  return { rows, options, height: top };
};

export const useModelOptions = (
  groups: readonly ModelGroup[],
  selectedId: string | undefined,
  listRef: RefObject<HTMLDivElement | null>,
  onSelect: (id: string) => void,
) => {
  const layout = useMemo(() => layOut(groups), [groups]);
  const { options } = layout;
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      options.findIndex(({ model }) => model.id === selectedId),
    ),
  );
  const activeIndex = Math.min(active, Math.max(0, options.length - 1));

  const reveal = (index: number) => {
    const list = listRef.current;
    const option = options[index];
    if (!list || !option) return;
    const start = index === 0 ? 0 : option.top - HEADING_HEIGHT;
    const end = option.top + OPTION_HEIGHT;
    if (start < list.scrollTop) list.scrollTop = start;
    else if (end > list.scrollTop + list.clientHeight) {
      list.scrollTop = end - list.clientHeight;
    }
  };

  const move = (index: number) => {
    const next = Math.min(options.length - 1, Math.max(0, index));
    setActive(next);
    reveal(next);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowDown: 1,
      ArrowUp: -1,
      PageDown: PAGE,
      PageUp: -PAGE,
    };
    if (event.key in steps) {
      event.preventDefault();
      move(activeIndex + steps[event.key]);
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      const option = options[activeIndex];
      if (option) onSelect(option.model.id);
    }
  };

  return {
    ...layout,
    activeIndex,
    setActive,
    reset: () => {
      setActive(0);
      if (listRef.current) listRef.current.scrollTop = 0;
    },
    onKeyDown,
  };
};

type OptionsState = ReturnType<typeof useModelOptions>;

export const getOptionId = (listId: string, index: number) =>
  `${listId}-${index}`;

export const ModelOptions = ({
  id,
  state,
  selectedId,
  listRef,
  onSelect,
}: {
  id: string;
  state: OptionsState;
  selectedId: string | undefined;
  listRef: RefObject<HTMLDivElement | null>;
  onSelect: (id: string) => void;
}) => {
  const { rows, options, height, activeIndex, setActive } = state;
  const [firstTop] = useState(() => {
    const selected = options.find(({ model }) => model.id === selectedId);
    return selected && selected.index > 0 ? selected.top : 0;
  });
  const [view, setView] = useState({ top: firstTop, height: 400 });

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = firstTop - list.clientHeight / 2;
    setView({ top: list.scrollTop, height: list.clientHeight });
  }, [firstTop, listRef]);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(() =>
      setView({ top: list.scrollTop, height: list.clientHeight }),
    );
    observer.observe(list);
    return () => observer.disconnect();
  }, [listRef]);

  const visible = rows.filter(
    ({ top }) =>
      top > view.top - OVERSCAN && top < view.top + view.height + OVERSCAN,
  );

  return (
    <div
      ref={listRef}
      id={id}
      role="listbox"
      aria-label="Models"
      tabIndex={-1}
      onScroll={({ currentTarget }) =>
        setView({
          top: currentTarget.scrollTop,
          height: currentTarget.clientHeight,
        })
      }
      className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-1 outline-none"
    >
      <div className="relative" style={{ height }}>
        {visible.map((row) =>
          row.kind === "heading" ? (
            <div
              key={`heading-${row.label}`}
              role="presentation"
              style={{ top: row.top, height: HEADING_HEIGHT }}
              className="absolute inset-x-0 flex items-end px-2 pb-1.5 text-xs font-medium text-muted-foreground"
            >
              {row.label}
            </div>
          ) : (
            <ModelOption
              key={row.model.id}
              id={getOptionId(id, row.index)}
              model={row.model}
              top={row.top}
              position={row.index + 1}
              count={options.length}
              isActive={row.index === activeIndex}
              isSelected={row.model.id === selectedId}
              onActivate={() => setActive(row.index)}
              onSelect={() => onSelect(row.model.id)}
            />
          ),
        )}
      </div>
    </div>
  );
};

const ModelOption = ({
  id,
  model,
  top,
  position,
  count,
  isActive,
  isSelected,
  onActivate,
  onSelect,
}: {
  id: string;
  model: AiModel;
  top: number;
  position: number;
  count: number;
  isActive: boolean;
  isSelected: boolean;
  onActivate: () => void;
  onSelect: () => void;
}) => {
  const context = formatContext(model.context);
  return (
    <button
      type="button"
      id={id}
      role="option"
      tabIndex={-1}
      aria-selected={isSelected}
      aria-setsize={count}
      aria-posinset={position}
      style={{ top, height: OPTION_HEIGHT }}
      onPointerMove={isActive ? undefined : onActivate}
      onClick={onSelect}
      className={cn(
        "absolute inset-x-0 flex cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-sm outline-none",
        isActive && "bg-accent text-accent-foreground",
      )}
    >
      <CheckIcon
        aria-hidden
        className={cn("size-4 shrink-0", !isSelected && "invisible")}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium">{model.name}</span>
          {model.isFree && (
            <Badge
              variant="outline"
              className="border-emerald-600/30 bg-emerald-50 px-1.5 py-0 text-emerald-800"
            >
              Free
            </Badge>
          )}
        </span>
        <span className="block truncate font-mono text-xs text-muted-foreground">
          {model.id}
        </span>
      </span>
      {context && (
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {context}
          <span className="max-sm:sr-only"> tokens</span>
        </span>
      )}
    </button>
  );
};
