import { Handle, type HandleProps } from "@xyflow/react";
import { cn } from "@/lib/utils";

export const BaseHandle = ({ className, ...props }: HandleProps) => (
  <Handle
    className={cn(
      "size-3! rounded-full! border-2! border-background! bg-slate-400! transition-colors duration-150 hover:bg-primary! dark:bg-slate-500!",
      "before:absolute before:-inset-2.5 before:rounded-full before:content-['']",
      "[&.connectingfrom]:bg-primary! [&.connectingto.valid]:bg-green-600! [&.connectingto:not(.valid)]:bg-red-600!",
      className,
    )}
    {...props}
  />
);
