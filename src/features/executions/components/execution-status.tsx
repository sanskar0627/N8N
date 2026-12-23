import {
  CheckCircle2Icon,
  ClockIcon,
  Loader2Icon,
  type LucideIcon,
  XCircleIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ExecutionStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { formatExecutionStatus } from "../lib/format-execution";

const STATUS_STYLE: Partial<
  Record<ExecutionStatus, { icon: LucideIcon; text: string; badge: string }>
> = {
  SUCCESS: {
    icon: CheckCircle2Icon,
    text: "text-emerald-600",
    badge: "bg-emerald-50 text-emerald-800",
  },
  FAILED: {
    icon: XCircleIcon,
    text: "text-red-600",
    badge: "bg-red-50 text-red-800",
  },
  RUNNING: {
    icon: Loader2Icon,
    text: "animate-spin text-sky-600",
    badge: "bg-sky-50 text-sky-800",
  },
};

export const ExecutionStatusIcon = ({
  status,
  className,
}: {
  status: ExecutionStatus;
  className?: string;
}) => {
  const style = STATUS_STYLE[status];
  const Icon = style?.icon ?? ClockIcon;
  return <Icon className={cn("size-4", style?.text, className)} />;
};

export const ExecutionStatusBadge = ({
  status,
}: {
  status: ExecutionStatus;
}) => (
  <Badge variant="secondary" className={STATUS_STYLE[status]?.badge}>
    {formatExecutionStatus(status)}
  </Badge>
);
