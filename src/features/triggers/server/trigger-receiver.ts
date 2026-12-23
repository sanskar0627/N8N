import { after, type NextRequest, NextResponse } from "next/server";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { readLimitedBytes } from "@/features/executions/lib/limited-response";
import { startTriggeredWorkflow } from "@/features/executions/lib/start-workflow";
import { isTooDeep } from "@/features/triggers/components/webhook-trigger/request";
import { getDeliveryEventId } from "@/features/triggers/lib/event-id";
import {
  isLoop,
  LOOP_MESSAGE,
  readHops,
} from "@/features/triggers/lib/loop-guard";
import { createRateLimiter } from "@/features/triggers/lib/rate-limit";
import { recordReceivedEvent } from "@/features/triggers/lib/received-event";
import { findTriggerNode } from "@/features/triggers/lib/webhook-access";
import type { NodeType } from "@/generated/prisma/enums";

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const REQUESTS_PER_MINUTE = 300;

type ReadEvent = {
  headers: Headers;
  payload: Record<string, unknown>;
  settings: Record<string, unknown>;
};

export type IncomingEvent =
  | { ignored: string }
  | { data: Record<string, unknown>; delivery: string | null | undefined };

type TriggerService = {
  name: string;
  type: NodeType;
  refusal: string;
  isAuthentic: (body: Uint8Array, headers: Headers, secret: string) => boolean;
  read: (event: ReadEvent) => IncomingEvent;
  marksConnected?: boolean;
};

const refuse = (
  error: string,
  status: number,
  headers?: Record<string, string>,
) => NextResponse.json({ ok: false, error }, { status, headers });

const parseObject = (body: Uint8Array): Record<string, unknown> | null => {
  try {
    const value = JSON.parse(new TextDecoder().decode(body));
    return value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      !isTooDeep(value)
      ? value
      : null;
  } catch {
    return null;
  }
};

export const createTriggerReceiver = ({
  name,
  type,
  refusal,
  isAuthentic,
  read,
  marksConnected = true,
}: TriggerService) => {
  const allowRequest = createRateLimiter(REQUESTS_PER_MINUTE);

  return async (request: NextRequest) => {
    const { searchParams } = request.nextUrl;
    const workflowId = (searchParams.get("workflowId") ?? "").replaceAll(
      "\0",
      "",
    );
    const nodeId = searchParams.get("nodeId") ?? "";

    try {
      if (!workflowId || !nodeId) return refuse(refusal, 401);
      if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
        return refuse("The event is too large. The limit is 2 MB.", 413);
      }
      const node = await findTriggerNode(type, nodeId, workflowId);
      if (!node) return refuse(refusal, 401);

      const { bytes, exceeded } = await readLimitedBytes(
        request.body,
        MAX_BODY_BYTES,
      );
      if (exceeded) {
        return refuse("The event is too large. The limit is 2 MB.", 413);
      }
      if (!isAuthentic(bytes, request.headers, node.secret)) {
        return refuse(refusal, 401);
      }

      const hops = readHops(request.headers);
      if (isLoop(hops)) return refuse(LOOP_MESSAGE, 508);
      const { allowed, retryAfterSeconds } = allowRequest(nodeId);
      if (!allowed) {
        return refuse("Too many events. Try again shortly.", 429, {
          "Retry-After": String(retryAfterSeconds),
        });
      }

      const payload = parseObject(bytes);
      if (!payload) return refuse("The event isn't valid JSON.", 400);

      const markConnected =
        marksConnected && typeof node.data.connectedAt !== "string";
      const event = read({
        headers: request.headers,
        payload,
        settings: node.data,
      });
      if ("ignored" in event) {
        if (markConnected) {
          await recordReceivedEvent({
            workflowId,
            nodeId,
            markConnected,
            isConnectionCheck: true,
          });
        }
        return NextResponse.json({ ok: true, ignored: event.ignored });
      }

      const { data, delivery } = event;
      const { duplicate, run } = await startTriggeredWorkflow(workflowId, {
        initialData: data,
        eventId: getDeliveryEventId(name, workflowId, nodeId, delivery, bytes),
        startNodeId: nodeId,
        hops,
      });
      after(async () => {
        if (!duplicate) {
          await recordReceivedEvent({
            workflowId,
            nodeId,
            data,
            markConnected,
          });
        }
        await run();
      });
      return NextResponse.json({
        ok: true,
        ...(duplicate ? { duplicate: true } : {}),
      });
    } catch (error) {
      console.error(
        `[${name} webhook] could not start run:`,
        toUserErrorMessage(error),
      );
      return refuse("Something went wrong. Try again in a moment.", 500);
    }
  };
};
