import { Skeleton } from "@/components/ui/skeleton";
import {
  CredentialsContainer,
  CredentialsLoading,
} from "@/features/credentials/components/credentials";

export default function Loading() {
  return (
    <CredentialsContainer
      search={<Skeleton className="h-9 w-full md:h-8 lg:w-60" />}
    >
      <CredentialsLoading />
    </CredentialsContainer>
  );
}
