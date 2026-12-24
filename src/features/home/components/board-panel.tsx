import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const BoardPanel = ({ children }: { children: ReactNode }) => (
  <section
    aria-label="Workflow board"
    className="grid overflow-hidden rounded-xl bg-sidebar text-slate-100 lg:grid-cols-[minmax(0,1fr)_16.5rem]"
  >
    {children}
  </section>
);

export const BoardMain = ({
  title,
  text,
  actions,
  children,
}: {
  title: string;
  text: ReactNode;
  actions: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex min-w-0 flex-col lg:min-h-92">
    <div className="flex flex-col gap-3 px-4 pt-4 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:pt-5">
      <div className="min-w-0 space-y-1">
        <h2 className="truncate text-lg leading-6 font-semibold tracking-tight">
          {title}
        </h2>
        <p className="text-sm text-slate-300">{text}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">{actions}</div>
    </div>
    {children}
  </div>
);

export const BoardList = ({
  title,
  footer,
  children,
}: {
  title: string;
  footer: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex min-w-0 flex-col border-slate-700 max-lg:border-t lg:border-l">
    <h3 className="px-4 pt-4 pb-1 text-xs text-slate-400 sm:pt-5">{title}</h3>
    <ul className="flex gap-1 p-2 max-lg:overflow-x-auto lg:flex-col">
      {children}
    </ul>
    <div className="mt-auto p-2 max-lg:hidden">{footer}</div>
  </div>
);

export const BoardTab = ({
  icon,
  title,
  text,
  isSelected,
  onSelect,
}: {
  icon: ReactNode;
  title: string;
  text: ReactNode;
  isSelected: boolean;
  onSelect: () => void;
}) => (
  <li className="max-lg:w-56 max-lg:shrink-0">
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg p-2 text-left outline-none transition-colors duration-150 hover:bg-sidebar-accent/60 focus-visible:ring-3 focus-visible:ring-ring/70",
        isSelected && "bg-sidebar-accent",
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-white">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span title={title} className="block truncate text-sm font-medium">
          {title}
        </span>
        <span className="block truncate text-xs text-slate-400">{text}</span>
      </span>
    </button>
  </li>
);

export const ON_BOARD_BUTTON =
  "border-slate-600 bg-transparent text-slate-100 hover:bg-sidebar-accent hover:text-white";
