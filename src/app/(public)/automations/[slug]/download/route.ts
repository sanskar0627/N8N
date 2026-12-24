import {
  automations,
  findAutomation,
} from "@/features/public/automations/library";
import { buildAutomationFile } from "@/features/public/automations/workflow-file";

export const dynamic = "force-static";
export const dynamicParams = false;

export const generateStaticParams = () =>
  automations.map(({ slug }) => ({ slug }));

export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) => {
  const automation = findAutomation((await params).slug);
  if (!automation) return new Response("Not found", { status: 404 });
  const { name, text } = buildAutomationFile(automation);
  return new Response(text, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "X-Robots-Tag": "noindex",
    },
  });
};
