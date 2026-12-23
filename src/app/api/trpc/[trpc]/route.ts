import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { readLimitedRequestBody } from "@/features/executions/lib/limited-response";
import { createTRPCContext } from "../../../../trpc/init";
import { appRouter } from "../../../../trpc/routers/_app";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BODY_BYTES = 4 * 1024 * 1024;

const readRequest = async (req: Request) => {
  if (req.method !== "POST") return req;
  const body = await readLimitedRequestBody(req, MAX_BODY_BYTES);
  return body === null
    ? null
    : new Request(req.url, { method: req.method, headers: req.headers, body });
};

const handler = async (request: Request) => {
  const req = await readRequest(request);
  if (!req) {
    return new Response("Request body is too large", { status: 413 });
  }

  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: createTRPCContext,
    responseMeta: () => ({
      headers: new Headers({ "Cache-Control": "private, no-store" }),
    }),
    onError: ({ path, error }) => {
      if (error.code === "INTERNAL_SERVER_ERROR") {
        console.error(`[trpc] ${path} failed:`, error.cause ?? error);
      }
    },
  });
};

export { handler as GET, handler as POST };
