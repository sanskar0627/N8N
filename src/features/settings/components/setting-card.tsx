import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const SettingCard = ({
  title,
  description,
  action,
  isDanger,
  children,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  isDanger?: boolean;
  children?: ReactNode;
}) => (
  <section
    aria-label={title}
    className={cn(
      "space-y-5 rounded-lg border bg-background p-4 sm:p-5",
      isDanger && "border-destructive/40",
    )}
  >
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0 space-y-1">
        <h2 className="text-[15px] leading-6 font-medium">{title}</h2>
        {description && (
          <p className="max-w-prose text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
    {children}
  </section>
);

export const Problem = ({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) =>
  children ? (
    <p id={id} role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;
