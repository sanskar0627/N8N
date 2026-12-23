import { Handle, type HandleProps, Position } from "@xyflow/react";
import { cn } from "@/lib/utils";

export const BaseHandle = ({ className, ...props }: HandleProps) => (
  <Handle
    className={cn(
      "size-3! rounded-full! border-2! border-background! bg-slate-400! transition-colors duration-150 hover:bg-primary! dark:bg-slate-500!",
      "before:absolute before:-inset-y-2.5 before:rounded-full before:content-['']",
      props.position === Position.Left
        ? "before:right-0 before:-left-5"
        : "before:left-0 before:-right-5",
      "[&.connectingfrom]:bg-primary! [&.connectingto.valid]:bg-green-600! [&.connectingto:not(.valid)]:bg-red-600!",
      className,
    )}
    {...props}
  />
);
