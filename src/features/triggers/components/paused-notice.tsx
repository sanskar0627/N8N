import { CirclePauseIcon } from "lucide-react";
import type { ReactNode } from "react";
import { UpgradeButton } from "@/features/subscriptions/components/upgrade-button";

export const PausedNotice = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section
    aria-label={title}
    className="flex flex-col gap-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm sm:flex-row sm:items-center"
  >
    <CirclePauseIcon
      aria-hidden
      className="size-5 shrink-0 text-amber-700 max-sm:hidden"
    />
    <div className="min-w-0 flex-1 space-y-0.5">
      <p className="font-medium text-amber-950">{title}</p>
      <p className="text-amber-900">{children}</p>
    </div>
    <UpgradeButton className="shrink-0 max-sm:w-full" />
  </section>
);
