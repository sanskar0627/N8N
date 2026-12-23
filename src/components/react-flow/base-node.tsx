import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const BaseNode = ({ className, ...props }: ComponentProps<"div">) => (
  <div
    className={cn(
      "relative flex size-15 items-center justify-center rounded-md border bg-card text-card-foreground shadow-xs transition-[border-color,box-shadow] duration-150",
      "hover:border-muted-foreground/50",
      "in-[.selected]:border-muted-foreground in-[.selected]:shadow-lg",
      "in-[.react-flow__node:focus-visible]:border-ring in-[.react-flow__node:focus-visible]:ring-3 in-[.react-flow__node:focus-visible]:ring-ring/50",
      className,
    )}
    {...props}
  />
);
