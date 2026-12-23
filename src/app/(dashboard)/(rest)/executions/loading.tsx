import { EntityPageSkeleton } from "@/components/entity-components";

export default function Loading() {
  return (
    <EntityPageSkeleton
      title="Executions"
      description="Review recent workflow runs, errors, and outputs"
    />
  );
}
