import { after, type NextRequest, NextResponse } from "next/server";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { readLimitedBytes } from "@/features/executions/lib/limited-response";
import { startTriggeredWorkflow } from "@/features/executions/lib/start-workflow";
import { safeCompareSecrets } from "@/features/triggers/components/google-form-trigger/utils";
import {
  buildWebhookData,
  getQuery,
  getSafeHeaders,
  getWebhookEventId,
  isLinkPreview,
  MAX_WEBHOOK_BYTES,
  parseWebhookBody,
  WEBHOOK_KEY_PARAM,
  WEBHOOK_TEST_PARAM,
  WebhookBodyError,
} from "@/features/triggers/components/webhook-trigger/request";
import {
  isLoop,
  LOOP_MESSAGE,
  readHops,
} from "@/features/triggers/lib/loop-guard";
import { createRateLimiter } from "@/features/triggers/lib/rate-limit";
import { recordReceivedEvent } from "@/features/triggers/lib/received-event";
import { findTriggerNode } from "@/features/triggers/lib/webhook-access";
import { NodeType } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";

const REQUESTS_PER_MINUTE = 120;
const allowRequest = createRateLimiter(REQUESTS_PER_MINUTE);

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "no-store",
};

const reply = (
  body: Record<string, unknown>,
  status: number,
  headers: Record<string, string> = {},
) => NextResponse.json(body, { status, headers: { ...HEADERS, ...headers } });

const refuse = (
  error: string,
  status: number,
  headers?: Record<string, string>,
) => reply({ ok: false, error }, status, headers);

const tooLarge = () =>
  refuse("The request is too large. The limit is 256 KB.", 413);

type RouteParams = { params: Promise<{ nodeId: string }> };

const receive = async (request: NextRequest, { params }: RouteParams) => {
  const { nodeId } = await params;
  const { searchParams } = request.nextUrl;

  try {
    const node = await findTriggerNode(NodeType.WEBHOOK_TRIGGER, nodeId);
    const isKeyValid = safeCompareSecrets(
      searchParams.get(WEBHOOK_KEY_PARAM) ?? "",
      node?.secret ?? "unset",
    );
    if (!node || !isKeyValid) {
      return refuse(
        "This link isn't active. Copy it again from the Webhook step in M9M.",
        404,
      );
    }

    if (isLinkPreview(request.method, request.headers)) {
      return reply({ ok: true, ignored: true }, 200);
    }

    const hops = readHops(request.headers);
    if (isLoop(hops)) return refuse(LOOP_MESSAGE, 508);

    const { allowed, retryAfterSeconds } = allowRequest(nodeId);
    if (!allowed) {
      return refuse(
        `Too many requests. This link accepts ${REQUESTS_PER_MINUTE} per minute.`,
        429,
        { "Retry-After": String(retryAfterSeconds) },
      );
    }

    const idempotencyKey = request.headers.get("idempotency-key");
    if (idempotencyKey && idempotencyKey.length > 255) {
      return refuse("Idempotency-Key can be up to 255 characters.", 400);
    }

    if (
      Number(request.headers.get("content-length") ?? 0) > MAX_WEBHOOK_BYTES
    ) {
      return tooLarge();
    }
    const { bytes, exceeded } = await readLimitedBytes(
      request.body,
      MAX_WEBHOOK_BYTES,
    );
    if (exceeded) return tooLarge();

    const { workflowId } = node;
    const data = buildWebhookData({
      method: request.method,
      query: getQuery(searchParams),
      headers: getSafeHeaders(request.headers),
      body: await parseWebhookBody(bytes, request.headers.get("content-type")),
    });

    if (searchParams.has(WEBHOOK_TEST_PARAM)) {
      await recordReceivedEvent({ workflowId, nodeId, data, isTest: true });
      return reply({ ok: true, test: true }, 200);
    }

    const { duplicate, run } = await startTriggeredWorkflow(workflowId, {
      initialData: data,
      eventId: getWebhookEventId(workflowId, nodeId, idempotencyKey),
      startNodeId: nodeId,
      hops,
    });
    after(async () => {
      if (!duplicate) await recordReceivedEvent({ workflowId, nodeId, data });
      await run();
    });
    return reply({ ok: true, ...(duplicate ? { duplicate: true } : {}) }, 202);
  } catch (error) {
    if (error instanceof WebhookBodyError) return refuse(error.message, 400);
    console.error("[webhook] could not start run:", toUserErrorMessage(error));
    return refuse("Something went wrong. Try again in a moment.", 500);
  }
};

export const GET = receive;
export const POST = receive;
export const PUT = receive;
export const PATCH = receive;

export const HEAD = () => new Response(null, { status: 200, headers: HEADERS });

export const OPTIONS = (request: NextRequest) =>
  new Response(null, {
    status: 204,
    headers: {
      ...HEADERS,
      Allow: "GET, POST, PUT, PATCH, HEAD, OPTIONS",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH",
      "Access-Control-Allow-Headers":
        request.headers.get("access-control-request-headers")?.slice(0, 500) ??
        "Content-Type, Idempotency-Key",
      "Access-Control-Max-Age": "86400",
      Vary: "Access-Control-Request-Headers",
    },
  });
