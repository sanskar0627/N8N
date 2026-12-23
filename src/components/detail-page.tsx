import type React from "react";
import { Skeleton } from "@/components/ui/skeleton";

export const DetailPage = ({ children }: { children: React.ReactNode }) => (
  <div className="px-4 py-4 md:px-6 md:py-6">
    <div className="mx-auto flex w-full max-w-screen-md flex-col gap-6">
      {children}
    </div>
  </div>
);

export const DetailSkeleton = ({ label }: { label: string }) => (
  <div aria-busy="true" aria-live="polite" className="space-y-4">
    <span className="sr-only">{label}</span>
    <Skeleton className="h-4 w-24" />
    <Skeleton className="h-7 w-64 max-w-full" />
    <Skeleton className="h-24 w-full rounded-lg" />
    <Skeleton className="h-56 w-full rounded-lg" />
  </div>
);
