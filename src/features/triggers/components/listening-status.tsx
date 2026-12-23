import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";

export const ListeningStatus = ({
  isDone,
  children,
}: {
  isDone: boolean;
  children: ReactNode;
}) => (
  <output className="flex items-center gap-2 text-sm font-medium">
    {isDone ? (
      <CheckIcon aria-hidden className="size-4 shrink-0 text-green-700" />
    ) : (
      <span aria-hidden className="relative flex size-2.5 shrink-0">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
      </span>
    )}
    <span>{children}</span>
  </output>
);
