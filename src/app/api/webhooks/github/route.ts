import { after, type NextRequest, NextResponse } from "next/server";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { readLimitedBytes } from "@/features/executions/lib/limited-response";
import { startTriggeredWorkflow } from "@/features/executions/lib/start-workflow";
import {
  isChosenGithubEvent,
  isNewGithubActivity,
  readGithubEvents,
  readOnlyNew,
} from "@/features/triggers/components/github-trigger/events";
import {
  buildGithubData,
  getGithubEventId,
  parseGithubBody,
  verifyGithubSignature,
} from "@/features/triggers/components/github-trigger/utils";
import { createRateLimiter } from "@/features/triggers/lib/rate-limit";
import { recordReceivedEvent } from "@/features/triggers/lib/received-event";
import { findTriggerNode } from "@/features/triggers/lib/webhook-access";
import { NodeType } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const allowRequest = createRateLimiter(300);

const refuse = (
  error: string,
  status: number,
  headers?: Record<string, string>,
) => NextResponse.json({ ok: false, error }, { status, headers });

const refuseSignature = () =>
  refuse(
    "The signature doesn't match. Check the payload URL, and paste the secret from the GitHub step in M9M again.",
    401,
  );

const tooLarge = () =>
  refuse("The payload is too large. The limit is 2 MB.", 413);

export async function POST(request: NextRequest) {
  const workflowId = request.nextUrl.searchParams.get("workflowId") ?? "";
  const nodeId = request.nextUrl.searchParams.get("nodeId") ?? "";

  try {
    const signature = request.headers.get("x-hub-signature-256");
    if (!workflowId || !nodeId || !signature) return refuseSignature();
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
      return tooLarge();
    }

    const node = await findTriggerNode(
      NodeType.GITHUB_TRIGGER,
      nodeId,
      workflowId.replaceAll("\0", ""),
    );
    if (!node) return refuseSignature();

    const { bytes, exceeded } = await readLimitedBytes(
      request.body,
      MAX_BODY_BYTES,
    );
    if (exceeded) return tooLarge();
    if (!verifyGithubSignature(bytes, signature, node.secret)) {
      return refuseSignature();
    }

    const { allowed, retryAfterSeconds } = allowRequest(nodeId);
    if (!allowed) {
      return refuse("Too many events. Try again shortly.", 429, {
        "Retry-After": String(retryAfterSeconds),
      });
    }

    const payload = parseGithubBody(bytes, request.headers.get("content-type"));
    if (!payload) return refuse("The payload isn't valid JSON.", 400);

    const event = request.headers.get("x-github-event") ?? "";
    const markConnected = typeof node.data.connectedAt !== "string";
    if (event === "ping") {
      await recordReceivedEvent({
        workflowId,
        nodeId,
        markConnected: true,
        isConnectionCheck: true,
      });
      return NextResponse.json({ ok: true, message: "Connected to M9M" });
    }

    const isWanted =
      isChosenGithubEvent(event, readGithubEvents(node.data.events)) &&
      (!readOnlyNew(node.data.onlyNew) || isNewGithubActivity(payload.action));
    if (!isWanted) {
      if (markConnected) {
        await recordReceivedEvent({
          workflowId,
          nodeId,
          markConnected,
          isConnectionCheck: true,
        });
      }
      return NextResponse.json({ ok: true, ignored: true, event });
    }

    const data = buildGithubData(event, payload);
    const { duplicate, run } = await startTriggeredWorkflow(workflowId, {
      initialData: data,
      eventId: getGithubEventId(
        workflowId,
        nodeId,
        request.headers.get("x-github-delivery"),
        bytes,
      ),
      startNodeId: nodeId,
    });
    after(async () => {
      if (!duplicate) {
        await recordReceivedEvent({ workflowId, nodeId, data, markConnected });
      }
      await run();
    });
    return NextResponse.json(
      { ok: true, event, ...(duplicate ? { duplicate: true } : {}) },
      { status: 202 },
    );
  } catch (error) {
    console.error(
      "[github webhook] could not start run:",
      toUserErrorMessage(error),
    );
    return refuse("Something went wrong. Try again in a moment.", 500);
  }
}
