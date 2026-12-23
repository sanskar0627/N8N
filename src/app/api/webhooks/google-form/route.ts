import { after, type NextRequest, NextResponse } from "next/server";
import { readNodeSecretSafe } from "@/features/credentials/lib/node-secret";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { readLimitedRequestBody } from "@/features/executions/lib/limited-response";
import { startTriggeredWorkflow } from "@/features/executions/lib/start-workflow";
import { googleFormWebhookPayloadSchema } from "@/features/triggers/components/google-form-trigger/schema";
import {
  buildGoogleFormInitialData,
  getGoogleFormEventId,
  safeCompareSecrets,
} from "@/features/triggers/components/google-form-trigger/utils";
import {
  isLoop,
  LOOP_MESSAGE,
  readHops,
} from "@/features/triggers/lib/loop-guard";
import { createRateLimiter } from "@/features/triggers/lib/rate-limit";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";

const MAX_BODY_BYTES = 256 * 1024;
const allowRequest = createRateLimiter(300);

const errorResponse = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

export async function POST(request: NextRequest) {
  const workflowId = request.nextUrl.searchParams.get("workflowId");
  const nodeId = request.nextUrl.searchParams.get("nodeId");

  if (!workflowId || !nodeId) {
    return errorResponse("Workflow ID and step ID are required", 400);
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return errorResponse("Content-Type must be application/json", 415);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return errorResponse("Request body is too large", 413);
  }

  const node = await prisma.node.findFirst({
    where: {
      id: nodeId,
      workflowId,
      type: NodeType.GOOGLE_FORM_TRIGGER,
    },
    select: { data: true },
  });

  const nodeData =
    node?.data && typeof node.data === "object" && !Array.isArray(node.data)
      ? (node.data as Record<string, unknown>)
      : {};
  const expectedSecret = readNodeSecretSafe(nodeData.secret);
  const providedSecret = request.headers.get("x-secret") ?? "";

  if (
    !node ||
    !expectedSecret ||
    !providedSecret ||
    !safeCompareSecrets(providedSecret, expectedSecret)
  ) {
    return errorResponse("Invalid or missing webhook secret", 401);
  }

  const hops = readHops(request.headers);
  if (isLoop(hops)) return errorResponse(LOOP_MESSAGE, 508);
  if (!allowRequest(nodeId).allowed) {
    return errorResponse("Too many submissions. Try again in a minute.", 429);
  }

  let body: unknown;
  try {
    const rawBody = await readLimitedRequestBody(request, MAX_BODY_BYTES);
    if (rawBody === null) {
      return errorResponse("Request body is too large", 413);
    }
    body = JSON.parse(rawBody);
  } catch {
    return errorResponse("Request body must be valid JSON", 400);
  }

  const payload = googleFormWebhookPayloadSchema.safeParse(body);
  if (!payload.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid Google Form submission",
        issues: payload.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  try {
    const { duplicate, run } = await startTriggeredWorkflow(workflowId, {
      initialData: buildGoogleFormInitialData(payload.data),
      eventId: getGoogleFormEventId(
        workflowId,
        nodeId,
        payload.data.responseId,
        payload.data.timestamp,
      ),
      startNodeId: nodeId,
      hops,
    });
    after(run);

    return NextResponse.json(
      {
        success: true,
        message: duplicate
          ? "Google Form submission was already received"
          : "Google Form submission accepted",
      },
      { status: 202 },
    );
  } catch (error) {
    console.error(
      "[google-form webhook] could not start run:",
      toUserErrorMessage(error),
    );
    return errorResponse("Failed to start the workflow", 500);
  }
}
