import {
  hasWorkflowListeners,
  publishTriggerEvent,
} from "@/features/executions/lib/status-bus";
import prisma from "@/lib/db";
import { buildSample } from "./sample";

const SAMPLE_INTERVAL_MS = 60_000;
const MAX_TRACKED = 5_000;

const lastSavedAt = new Map<string, number>();

type ReceivedEvent = {
  workflowId: string;
  nodeId: string;
  data?: Record<string, unknown>;
  isTest?: boolean;
  isConnectionCheck?: boolean;
  markConnected?: boolean;
};

export const recordReceivedEvent = async ({
  workflowId,
  nodeId,
  data,
  isTest = false,
  isConnectionCheck = false,
  markConnected = false,
}: ReceivedEvent) => {
  const now = new Date();
  const isWatched = hasWorkflowListeners(workflowId);
  const isDue =
    now.getTime() - (lastSavedAt.get(nodeId) ?? 0) >= SAMPLE_INTERVAL_MS;
  let sample: ReturnType<typeof buildSample> | undefined;

  try {
    if (data && (isTest || isWatched || isDue)) sample = buildSample(data, now);
    if (sample) {
      lastSavedAt.delete(nodeId);
      lastSavedAt.set(nodeId, now.getTime());
      if (lastSavedAt.size > MAX_TRACKED) {
        const oldest = lastSavedAt.keys().next().value;
        if (oldest !== undefined) lastSavedAt.delete(oldest);
      }
    }
    if (sample || markConnected) {
      const patch = {
        ...(sample ? { sample } : {}),
        ...(markConnected ? { connectedAt: now.toISOString() } : {}),
      };
      await prisma.$executeRaw`
        UPDATE "Node" SET "data" = "data" || ${JSON.stringify(patch)}::jsonb
        WHERE "id" = ${nodeId} AND "workflowId" = ${workflowId}
      `;
    }
  } catch (error) {
    console.error(
      "[triggers] could not save the last event:",
      error instanceof Error ? error.message : error,
    );
  }

  publishTriggerEvent(workflowId, {
    nodeId,
    receivedAt: now.toISOString(),
    isTest,
    isConnectionCheck,
    ...(sample ? { sample } : {}),
  });
};
