import { after, type NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { readNodeSecretSafe } from "@/features/credentials/lib/node-secret";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { readLimitedRequestBody } from "@/features/executions/lib/limited-response";
import { startTriggeredWorkflow } from "@/features/executions/lib/start-workflow";
import { stripeEventTypesSchema } from "@/features/triggers/components/stripe-trigger/schema";
import {
  buildStripeInitialData,
  getStripeEventId,
  shouldProcessStripeEvent,
} from "@/features/triggers/components/stripe-trigger/utils";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";

const MAX_BODY_BYTES = 512 * 1024;
const stripe = new Stripe("sk_test_m9m_webhook_verification");

const errorResponse = (error: string, status: number) =>
  NextResponse.json({ received: false, error }, { status });

export async function POST(request: NextRequest) {
  const workflowId = request.nextUrl.searchParams.get("workflowId");
  const nodeId = request.nextUrl.searchParams.get("nodeId");

  if (!workflowId || !nodeId) {
    return errorResponse("Workflow ID and node ID are required", 400);
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return errorResponse("Content-Type must be application/json", 415);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return errorResponse("Request body is too large", 413);
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return errorResponse("Stripe-Signature header is required", 400);
  }

  const node = await prisma.node.findFirst({
    where: {
      id: nodeId,
      workflowId,
      type: NodeType.STRIPE_TRIGGER,
    },
    select: { data: true },
  });

  if (!node) {
    return errorResponse("Invalid Stripe signature", 400);
  }

  const nodeData =
    node.data && typeof node.data === "object" && !Array.isArray(node.data)
      ? (node.data as Record<string, unknown>)
      : {};
  const webhookSecret = readNodeSecretSafe(nodeData.webhookSecret);

  if (!webhookSecret) {
    return errorResponse("Invalid Stripe signature", 400);
  }

  let rawBody: string | null;
  try {
    rawBody = await readLimitedRequestBody(request, MAX_BODY_BYTES);
  } catch {
    return errorResponse("Could not read request body", 400);
  }

  if (rawBody === null) {
    return errorResponse("Request body is too large", 413);
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      webhookSecret,
      300,
    );
  } catch {
    return errorResponse("Invalid Stripe signature", 400);
  }

  const allowedEventTypes =
    stripeEventTypesSchema.safeParse(nodeData.allowedEventTypes).data ?? [];
  if (!shouldProcessStripeEvent(event.type, allowedEventTypes)) {
    return NextResponse.json({
      received: true,
      ignored: true,
      eventType: event.type,
    });
  }

  try {
    const { duplicate, run } = await startTriggeredWorkflow(workflowId, {
      initialData: buildStripeInitialData(event),
      eventId: getStripeEventId(workflowId, nodeId, event.id),
      startNodeId: nodeId,
    });
    after(run);

    return NextResponse.json(
      {
        received: true,
        eventId: event.id,
        ...(duplicate ? { duplicate: true } : {}),
      },
      { status: 202 },
    );
  } catch (error) {
    console.error(
      "[stripe webhook] could not start run:",
      toUserErrorMessage(error),
    );
    return errorResponse("Failed to start workflow execution", 500);
  }
}
