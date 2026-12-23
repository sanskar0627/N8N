import type { Metadata } from "next";
import type { SearchParams } from "nuqs/server";
import { pathWithSearch } from "@/features/auth/lib/return-path";
import { requireSession } from "@/features/auth/server/session";
import { TemplatesPage } from "@/features/workflows/components/templates";
import { getTemplateSummaries } from "@/features/workflows/templates";

export const metadata: Metadata = { title: "Templates" };

const Page = async ({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) => {
  await requireSession(pathWithSearch("/templates", await searchParams));
  return <TemplatesPage templates={getTemplateSummaries()} />;
};

export default Page;
