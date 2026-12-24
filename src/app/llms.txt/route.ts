import { getLlmsText } from "@/components/seo/llms-text";

export const dynamic = "force-dynamic";

export const GET = () =>
  new Response(getLlmsText(), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
