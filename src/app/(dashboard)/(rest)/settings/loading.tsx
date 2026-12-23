import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div aria-busy="true" className="space-y-5">
      <span className="sr-only">Loading settings</span>
      <Skeleton className="h-56 rounded-lg" />
    </div>
  );
}
