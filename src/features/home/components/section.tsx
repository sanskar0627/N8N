import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Section = ({
  title,
  link,
  className,
  children,
}: {
  title: string;
  link?: { href: string; label: string };
  className?: string;
  children: ReactNode;
}) => (
  <section aria-label={title} className={cn("min-w-0 space-y-2.5", className)}>
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-sm font-medium">{title}</h2>
      {link && (
        <Link
          href={link.href}
          className="rounded-sm text-xs text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {link.label}
        </Link>
      )}
    </div>
    {children}
  </section>
);

export const RowLink = ({
  href,
  icon,
  title,
  children,
  end,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  children: ReactNode;
  end?: ReactNode;
}) => (
  <Link
    href={href}
    className="flex items-center gap-3 px-4 py-3 outline-none transition-colors duration-150 hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
  >
    <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted/40 text-muted-foreground">
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span title={title} className="block truncate text-sm font-medium">
        {title}
      </span>
      <span className="block truncate text-xs text-muted-foreground">
        {children}
      </span>
    </span>
    {end}
  </Link>
);

export const Rows = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y overflow-hidden rounded-lg border bg-background">
    {children}
  </ul>
);
