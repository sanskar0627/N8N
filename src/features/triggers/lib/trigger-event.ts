import { readSample, type TriggerSample } from "./sample";

export type TriggerEventMessage = {
  type: "trigger";
  nodeId: string;
  receivedAt: string;
  isTest: boolean;
  isConnectionCheck: boolean;
  sample?: TriggerSample;
};

export const parseTriggerEvent = (raw: string): TriggerEventMessage | null => {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;

  const event = value as Record<string, unknown>;
  if (
    event.type !== "trigger" ||
    typeof event.nodeId !== "string" ||
    typeof event.receivedAt !== "string"
  ) {
    return null;
  }
  return {
    type: "trigger",
    nodeId: event.nodeId,
    receivedAt: event.receivedAt,
    isTest: event.isTest === true,
    isConnectionCheck: event.isConnectionCheck === true,
    sample: readSample(event.sample) ?? undefined,
  };
};
