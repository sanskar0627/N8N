import { serve } from "inngest/next";
import type { NextRequest } from "next/server";
import { inngest } from "@/inngest/client";
import { executeWorkflow } from "@/inngest/functions";
import { isInngestEndpointEnabled } from "@/inngest/utils";

const handlers = serve({
  client: inngest,
  functions: [executeWorkflow],
});

const guard =
  (handler: typeof handlers.POST): typeof handlers.POST =>
  (request: NextRequest, context: unknown) =>
    isInngestEndpointEnabled()
      ? handler(request, context)
      : Promise.resolve(new Response("Not found", { status: 404 }));

export const GET = guard(handlers.GET);
export const POST = guard(handlers.POST);
export const PUT = guard(handlers.PUT);
