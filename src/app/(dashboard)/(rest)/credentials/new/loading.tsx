import { DetailPage, DetailSkeleton } from "@/components/detail-page";

export default function Loading() {
  return (
    <DetailPage>
      <DetailSkeleton label="Loading" />
    </DetailPage>
  );
}
