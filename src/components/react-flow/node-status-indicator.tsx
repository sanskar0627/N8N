import { CheckIcon, Loader2Icon, MinusIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type NodeStatus =
  | "loading"
  | "success"
  | "error"
  | "skipped"
  | "initial";

const LABELS = {
  loading: "Running",
  success: "Succeeded",
  error: "Failed",
  skipped: "Skipped",
};

const ICONS = {
  loading: Loader2Icon,
  success: CheckIcon,
  error: XIcon,
  skipped: MinusIcon,
};

const BORDERS = {
  loading: "bg-blue-500/20",
  success: "bg-green-600/60 dark:bg-green-400/60",
  error: "bg-red-600/60 dark:bg-red-400/60",
  skipped: "hidden",
};

const BADGES = {
  loading: "bg-blue-600",
  success: "bg-green-600",
  error: "bg-red-600",
  skipped: "bg-slate-400",
};

export const NodeStatusIndicator = ({
  status = "initial",
  className,
  badgeClassName = "-right-2",
  children,
}: {
  status?: NodeStatus;
  className?: string;
  badgeClassName?: string;
  children: ReactNode;
}) => {
  if (status === "initial") return <div className="relative">{children}</div>;

  const Icon = ICONS[status];

  return (
    <div className="relative">
      <div
        aria-hidden
        className={cn(
          "absolute -inset-[3px] overflow-hidden rounded-[9px]",
          BORDERS[status],
          className,
        )}
      >
        {status === "loading" && (
          <div className="absolute -inset-1/2 animate-spin rounded-full bg-[conic-gradient(from_0deg,rgb(37_99_235)_0deg,transparent_270deg)] [animation-duration:1.6s] motion-reduce:animate-none motion-reduce:bg-blue-600/60 motion-reduce:bg-none" />
        )}
      </div>
      <div className={cn(status === "skipped" && "opacity-50")}>{children}</div>
      <span
        className={cn(
          "absolute -top-2 z-10 flex size-4.5 items-center justify-center rounded-full border-2 border-background text-white",
          BADGES[status],
          badgeClassName,
        )}
      >
        <Icon
          aria-hidden
          className={cn(
            "size-2.5 stroke-4",
            status === "loading" && "animate-spin motion-reduce:animate-none",
          )}
        />
        <span className="sr-only">{LABELS[status]}</span>
      </span>
    </div>
  );
};
