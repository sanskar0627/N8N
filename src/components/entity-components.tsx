"use client";

import {
  AlertTriangleIcon,
  Loader2Icon,
  MoreVerticalIcon,
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  TrashIcon,
  WorkflowIcon,
} from "lucide-react";
import Link from "next/link";
import type React from "react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./ui/empty";
import { Input } from "./ui/input";
import { Skeleton } from "./ui/skeleton";

type EntityHeaderProps = {
  title: string;
  description?: string;
};

export const EntityHeader = ({ title, description }: EntityHeaderProps) => {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {description && (
        <p className="text-sm text-muted-foreground">{description}</p>
      )}
    </div>
  );
};

type EntityContainerProps = {
  children: React.ReactNode;
  header?: React.ReactNode;
  search?: React.ReactNode;
  pagination?: React.ReactNode;
  action?: React.ReactNode;
};

export const EntityContainer = ({
  children,
  header,
  search,
  pagination,
  action,
}: EntityContainerProps) => {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-col gap-3 border-b bg-background px-4 py-4 lg:flex-row lg:items-center lg:justify-between md:px-6">
        <div className="min-w-0">{header}</div>
        {(search || action) && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:justify-end">
            {search}
            {action}
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-4 py-4 md:px-6 md:py-5">
        <div className="mx-auto flex h-full max-w-6xl flex-col">{children}</div>
      </div>
      {pagination && (
        <div className="border-t bg-background px-4 py-2.5 md:px-6">
          <div className="mx-auto max-w-6xl">{pagination}</div>
        </div>
      )}
    </div>
  );
};

interface EntitySearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export const EntitySearch = ({
  value,
  onChange,
  placeholder = "Search",
}: EntitySearchProps) => {
  return (
    <div className="relative w-full min-w-0 lg:w-60">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        aria-label={placeholder}
        className="h-9 bg-background pr-3 pl-8 shadow-none md:h-8 [&::-webkit-search-cancel-button]:grayscale"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
};

interface StateViewProps {
  message?: string;
}

export const LoadingView = ({ message }: StateViewProps) => {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="flex flex-1 flex-col items-center justify-center gap-3"
    >
      <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
      {!!message && <p className="text-sm text-muted-foreground">{message}</p>}
    </div>
  );
};

interface ErrorViewProps extends StateViewProps {
  title?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const ErrorView = ({
  title,
  message,
  actionLabel,
  onAction,
}: ErrorViewProps) => {
  return (
    <div
      role="alert"
      className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-16 text-center"
    >
      <AlertTriangleIcon className="size-5 text-destructive" />
      <div className="space-y-1">
        {!!title && <p className="text-sm font-medium">{title}</p>}
        {!!message && (
          <p className="text-sm text-muted-foreground">{message}</p>
        )}
      </div>
      {!!onAction && (
        <Button size="sm" variant="outline" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
};

const SKELETON_ROWS = ["a", "b", "c", "d", "e", "f"];

export const EntityListSkeleton = ({ label }: { label: string }) => (
  <div
    aria-busy="true"
    aria-live="polite"
    className="overflow-hidden rounded-lg border bg-background"
  >
    <span className="sr-only">{label}</span>
    {SKELETON_ROWS.map((row) => (
      <div
        key={row}
        className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0"
      >
        <Skeleton className="size-9 shrink-0" />
        <div className="flex h-9 min-w-0 flex-1 flex-col justify-center gap-2">
          <Skeleton className="h-3 w-40 max-w-[60%]" />
          <Skeleton className="h-2.5 w-56 max-w-[80%]" />
        </div>
      </div>
    ))}
  </div>
);

interface EntityPaginationProps {
  page: number;
  totalPages: number;
  totalCount: number;
  noun: string;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

export const EntityPagination = ({
  page,
  totalPages,
  totalCount,
  noun,
  onPageChange,
  disabled,
}: EntityPaginationProps) => {
  return (
    <div className="flex min-h-8 items-center justify-between gap-2">
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {totalCount} {totalCount === 1 ? noun : `${noun}s`}
        {totalPages > 1 && ` · Page ${page} of ${totalPages}`}
      </p>
      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-2">
          <Button
            disabled={page <= 1 || disabled}
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </Button>
          <Button
            disabled={page >= totalPages || disabled}
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
};

interface EmptyViewProps extends StateViewProps {
  onNew?: () => void;
  isPending?: boolean;
  title?: string;
  actionLabel?: string;
  icon?: React.ReactNode;
}

export const EmptyView = ({
  message,
  onNew,
  isPending,
  title = "Nothing here yet",
  actionLabel = "Create workflow",
  icon = <WorkflowIcon className="size-6" />,
}: EmptyViewProps) => {
  return (
    <Empty className="min-h-[320px] rounded-lg border bg-background">
      <EmptyHeader>
        <EmptyMedia
          variant="icon"
          className="size-12 rounded-xl bg-primary/10 text-primary"
        >
          {icon}
        </EmptyMedia>
        <EmptyTitle className="text-base">{title}</EmptyTitle>
        {!!message && <EmptyDescription>{message}</EmptyDescription>}
      </EmptyHeader>
      {!!onNew && (
        <EmptyContent>
          <Button size="sm" onClick={onNew} disabled={isPending}>
            {isPending && <Loader2Icon className="size-4 animate-spin" />}
            {actionLabel}
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
};

export const NoResultsView = ({
  title,
  onClear,
  clearLabel = "Clear search",
}: {
  title: string;
  onClear: () => void;
  clearLabel?: string;
}) => (
  <Empty className="min-h-[320px] rounded-lg border bg-background">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <SearchXIcon />
      </EmptyMedia>
      <EmptyTitle className="max-w-full text-base break-words">
        {title}
      </EmptyTitle>
      <EmptyDescription>Try a different search or filter.</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <Button size="sm" variant="outline" onClick={onClear}>
        {clearLabel}
      </Button>
    </EmptyContent>
  </Empty>
);

interface EntityListProps<T> {
  items: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  getKey?: (item: T, index: number) => string | number;
  emptyView?: React.ReactNode;
  isStale?: boolean;
  className?: string;
}

export function EntityList<T>({
  items,
  renderItem,
  getKey,
  emptyView,
  isStale,
  className,
}: EntityListProps<T>) {
  if (items.length === 0 && emptyView) {
    return (
      <div className="flex flex-1 flex-col justify-center">{emptyView}</div>
    );
  }

  return (
    <ul
      aria-busy={isStale}
      className={cn(
        "rounded-lg border bg-background transition-opacity duration-150",
        isStale && "opacity-60",
        className,
      )}
    >
      {items.map((item, index) => (
        <li
          key={getKey ? getKey(item, index) : index}
          className="border-b last:border-b-0"
        >
          {renderItem(item, index)}
        </li>
      ))}
    </ul>
  );
}

interface EntityItemProps {
  href: string;
  title: string;
  subtitle?: React.ReactNode;
  image?: React.ReactNode;
  actions?: React.ReactNode;
  menuItems?: React.ReactNode;
  onRemove?: () => Promise<unknown>;
  removeDescription?: string;
  isRemoving?: boolean;
  className?: string;
}

export const EntityItem = ({
  href,
  title,
  subtitle,
  image,
  actions,
  menuItems,
  onRemove,
  removeDescription = "This can't be undone.",
  isRemoving,
  className,
}: EntityItemProps) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  const handleRemove = async () => {
    if (isRemoving) return;
    try {
      await onRemove?.();
    } catch {}
    setConfirmOpen(false);
  };

  return (
    <div
      className={cn(
        "relative flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 hover:bg-muted/60",
        isRemoving && "pointer-events-none opacity-50",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {image && (
          <div className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-muted/40 text-muted-foreground">
            {image}
          </div>
        )}
        <div className="min-w-0">
          <Link
            href={href}
            title={title}
            className="block truncate text-sm font-medium outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
          >
            {title}
          </Link>
          {subtitle && (
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>
      {(actions || onRemove) && (
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          {onRemove && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  ref={menuButton}
                  variant="ghost"
                  size="icon"
                  aria-label={`Actions for ${title}`}
                  className="relative z-10 size-8 text-muted-foreground pointer-coarse:size-10"
                >
                  <MoreVerticalIcon className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                onCloseAutoFocus={(event) => {
                  if (document.querySelector("[role=dialog]")) {
                    event.preventDefault();
                  }
                }}
              >
                {menuItems}
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setConfirmOpen(true)}
                >
                  <TrashIcon className="size-4" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}
      {onRemove && (
        <AlertDialog
          open={confirmOpen}
          onOpenChange={(open) => !isRemoving && setConfirmOpen(open)}
        >
          <AlertDialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              menuButton.current?.focus();
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle className="max-w-full break-words">
                Delete "{title}"?
              </AlertDialogTitle>
              <AlertDialogDescription>
                {removeDescription}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isRemoving}>
                Cancel
              </AlertDialogCancel>
              <Button
                variant="destructive"
                disabled={isRemoving}
                onClick={handleRemove}
              >
                {isRemoving && <Loader2Icon className="size-4 animate-spin" />}
                {isRemoving ? "Deleting..." : "Delete"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
};

export const EntityCreateButton = ({
  label,
  onClick,
  href,
  disabled,
  isCreating,
}: {
  label: string;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  isCreating?: boolean;
}) => {
  if (href) {
    return (
      <Button size="sm" className="h-9 md:h-8 pointer-coarse:h-10" asChild>
        <Link href={href}>
          <PlusIcon className="size-4" />
          {label}
        </Link>
      </Button>
    );
  }

  return (
    <Button
      size="sm"
      className="h-9 md:h-8 pointer-coarse:h-10"
      disabled={disabled || isCreating}
      onClick={onClick}
    >
      {isCreating ? (
        <Loader2Icon className="size-4 animate-spin" />
      ) : (
        <PlusIcon className="size-4" />
      )}
      {label}
    </Button>
  );
};

export const EntityPageSkeleton = ({
  title,
  description,
}: EntityHeaderProps) => (
  <EntityContainer
    header={<EntityHeader title={title} description={description} />}
    search={<Skeleton className="h-9 w-full md:h-8 lg:w-60" />}
  >
    <EntityListSkeleton label={`Loading ${title.toLowerCase()}`} />
  </EntityContainer>
);
