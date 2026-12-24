import { EntityContainer } from "@/components/entity-components";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <EntityContainer
      header={
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
      }
    >
      <div aria-busy="true" className="space-y-7">
        <span className="sr-only">Loading your overview</span>
        <Skeleton className="h-96 rounded-xl" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Skeleton className="h-64 rounded-lg" />
          <Skeleton className="h-64 rounded-lg" />
        </div>
      </div>
    </EntityContainer>
  );
}
