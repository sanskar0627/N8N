import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const PlaceholderNode = ({
  className,
  ...props
}: ComponentProps<"button">) => (
  <button
    type="button"
    className={cn(
      "nodrag nopan pointer-events-auto relative flex size-20 items-center justify-center rounded-md border-2 border-dashed border-gray-400 bg-card text-gray-500 outline-none transition-colors duration-150",
      "hover:border-primary hover:text-primary focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
      className,
    )}
    {...props}
  />
);
