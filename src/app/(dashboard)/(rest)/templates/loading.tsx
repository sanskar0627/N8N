import { EntityContainer, EntityHeader } from "@/components/entity-components";
import { Skeleton } from "@/components/ui/skeleton";

const CARDS = ["a", "b", "c", "d", "e", "f"];

export default function Loading() {
  return (
    <EntityContainer
      header={
        <EntityHeader
          title="Templates"
          description="Ready-made workflows. Pick one and make it yours"
        />
      }
    >
      <div aria-busy="true" className="space-y-5">
        <span className="sr-only">Loading templates</span>
        <Skeleton className="h-9 w-full max-w-lg" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CARDS.map((card) => (
            <Skeleton key={card} className="h-44 rounded-lg" />
          ))}
        </div>
      </div>
    </EntityContainer>
  );
}
