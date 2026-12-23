import type { NextRequest } from "next/server";
import { loadWithoutAbandoned } from "@/features/executions/lib/execution-store";
import {
  type ExecutionStatusMessage,
  getLatestRunMessages,
  openStatusStreams,
  type StatusMessage,
  subscribeToWorkflow,
} from "@/features/executions/lib/status-bus";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 15_000;
const MAX_CONNECTION_MS = 30 * 60_000;

const findExecutionMessage = async (
  workflowId: string,
  executionId?: string,
): Promise<ExecutionStatusMessage | null> => {
  const execution = await prisma.execution.findFirst({
    where: executionId
      ? { workflowId, id: executionId }
      : { workflowId, status: "RUNNING" },
    orderBy: { startedAt: "desc" },
    select: { id: true, status: true, error: true },
  });

  return execution
    ? {
        type: "execution",
        executionId: execution.id,
        status: execution.status,
        ...(execution.error ? { error: execution.error } : {}),
      }
    : null;
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ workflowId: string }> },
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { workflowId } = await params;
  const watchedId = request.headers.get("last-event-id") ?? undefined;
  const [workflow, fallback] = await Promise.all([
    prisma.workflow.findFirst({
      where: { id: workflowId, userId: session.user.id },
      select: { id: true },
    }),
    getLatestRunMessages(workflowId).length === 0
      ? loadWithoutAbandoned(() => findExecutionMessage(workflowId, watchedId))
      : null,
  ]);
  if (!workflow) {
    return Response.json({ error: "Workflow not found" }, { status: 404 });
  }

  const encoder = new TextEncoder();
  let close = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const running = new Set<string>();

      const write = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          close();
        }
      };

      const send = (message: StatusMessage) => {
        if (message.type === "execution") {
          if (message.status === "RUNNING") {
            running.add(message.executionId);
          } else {
            running.delete(message.executionId);
          }
        }
        write(
          `id: ${message.executionId}\ndata: ${JSON.stringify(message)}\n\n`,
        );
      };

      const heartbeat = async () => {
        write(": ping\n\n");
        for (const executionId of [...running]) {
          const message = await findExecutionMessage(
            workflowId,
            executionId,
          ).catch(() => null);
          if (
            message &&
            message.status !== "RUNNING" &&
            running.has(executionId)
          ) {
            send(message);
          }
        }
      };

      const heartbeatTimer = setInterval(heartbeat, HEARTBEAT_MS);
      const lifetimeTimer = setTimeout(() => close(), MAX_CONNECTION_MS);
      const unsubscribe = subscribeToWorkflow(workflowId, send, (event) =>
        write(`data: ${JSON.stringify(event)}\n\n`),
      );
      const closeOnShutdown = () => close();
      openStatusStreams.add(closeOnShutdown);

      close = () => {
        close = () => {};
        clearInterval(heartbeatTimer);
        clearTimeout(lifetimeTimer);
        unsubscribe();
        openStatusStreams.delete(closeOnShutdown);
        try {
          controller.close();
        } catch {}
      };
      request.signal.addEventListener("abort", () => close(), { once: true });

      write("retry: 2000\n\n");
      const replay = getLatestRunMessages(workflowId);
      for (const message of replay.length > 0 ? replay : [fallback]) {
        if (message) {
          send(message);
        }
      }
    },
    cancel() {
      close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
