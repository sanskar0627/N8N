import type { Branch } from "@/features/executions/lib/branches";
import type { TriggerEventMessage } from "@/features/triggers/lib/trigger-event";

export type NodeStatusMessage = {
  type: "node";
  executionId: string;
  nodeId: string;
  status: "loading" | "success" | "error" | "skipped";
  error?: string;
  branch?: Branch;
};

export type ExecutionStatusMessage = {
  type: "execution";
  executionId: string;
  status: "RUNNING" | "SUCCESS" | "FAILED";
  error?: string;
};

export type StatusMessage = NodeStatusMessage | ExecutionStatusMessage;

type Listener = (message: StatusMessage) => void;
type TriggerListener = (message: TriggerEventMessage) => void;

type Run = {
  execution: ExecutionStatusMessage;
  nodes: Map<string, NodeStatusMessage>;
};

type Channel = {
  runs: Map<string, Run>;
  listeners: Set<Listener>;
  triggerListeners?: Set<TriggerListener>;
};

const MAX_CHANNELS = 500;
const MAX_RUNS_PER_CHANNEL = 5;

const NODE_STATUS_ORDER = {
  loading: 1,
  skipped: 2,
  error: 2,
  success: 3,
} as const;

const globalForBus = globalThis as unknown as {
  __m9mStatusBus?: Map<string, Channel>;
  __m9mStatusStreams?: Set<() => void>;
};
globalForBus.__m9mStatusBus ??= new Map();
const channels = globalForBus.__m9mStatusBus;

const trackOpenStreams = () => {
  const streams = new Set<() => void>();
  process.once("SIGTERM", () => {
    for (const close of [...streams]) close();
  });
  return streams;
};
globalForBus.__m9mStatusStreams ??= trackOpenStreams();

export const openStatusStreams = globalForBus.__m9mStatusStreams;

const touchChannel = (workflowId: string) => {
  const channel = channels.get(workflowId) ?? {
    runs: new Map<string, Run>(),
    listeners: new Set<Listener>(),
  };
  channels.delete(workflowId);
  channels.set(workflowId, channel);

  if (channels.size > MAX_CHANNELS) {
    for (const [id, candidate] of channels) {
      if (id !== workflowId && candidate.listeners.size === 0) {
        channels.delete(id);
        break;
      }
    }
  }

  return channel;
};

const emit = (channel: Channel, message: StatusMessage) => {
  for (const listener of [...channel.listeners]) {
    try {
      listener(message);
    } catch {
      channel.listeners.delete(listener);
    }
  }
};

const startRun = (channel: Channel, executionId: string) => {
  const run: Run = {
    execution: { type: "execution", executionId, status: "RUNNING" },
    nodes: new Map(),
  };
  channel.runs.delete(executionId);
  channel.runs.set(executionId, run);

  if (channel.runs.size > MAX_RUNS_PER_CHANNEL) {
    const oldest = channel.runs.keys().next().value;
    if (oldest !== undefined) {
      channel.runs.delete(oldest);
    }
  }

  emit(channel, run.execution);
  return run;
};

export const publishRunStarted = (workflowId: string, executionId: string) => {
  startRun(touchChannel(workflowId), executionId);
};

export const publishRunFinished = (
  workflowId: string,
  executionId: string,
  status: "SUCCESS" | "FAILED",
  error?: string,
) => {
  const channel = touchChannel(workflowId);
  const run = channel.runs.get(executionId) ?? startRun(channel, executionId);
  if (run.execution.status === status) {
    return;
  }

  run.execution = {
    type: "execution",
    executionId,
    status,
    ...(error ? { error } : {}),
  };
  emit(channel, run.execution);
};

export const publishNodeStatus = (
  workflowId: string,
  message: Omit<NodeStatusMessage, "type">,
) => {
  const channel = touchChannel(workflowId);
  const run =
    channel.runs.get(message.executionId) ??
    startRun(channel, message.executionId);
  const previous = run.nodes.get(message.nodeId);
  if (
    previous &&
    NODE_STATUS_ORDER[message.status] <= NODE_STATUS_ORDER[previous.status]
  ) {
    return;
  }

  const event: NodeStatusMessage = { type: "node", ...message };
  run.nodes.set(message.nodeId, event);
  emit(channel, event);
};

export const getLatestRunMessages = (workflowId: string): StatusMessage[] => {
  const run = [...(channels.get(workflowId)?.runs.values() ?? [])].at(-1);
  if (!run) {
    return [];
  }

  const { executionId, status } = run.execution;
  const started: ExecutionStatusMessage = {
    type: "execution",
    executionId,
    status: "RUNNING",
  };
  return [
    started,
    ...run.nodes.values(),
    ...(status === "RUNNING" ? [] : [run.execution]),
  ];
};

export const hasWorkflowListeners = (workflowId: string) =>
  (channels.get(workflowId)?.listeners.size ?? 0) > 0;

export const publishTriggerEvent = (
  workflowId: string,
  event: Omit<TriggerEventMessage, "type">,
) => {
  const listeners = channels.get(workflowId)?.triggerListeners ?? [];
  for (const listener of [...listeners]) {
    try {
      listener({ type: "trigger", ...event });
    } catch {}
  }
};

export const subscribeToWorkflow = (
  workflowId: string,
  listener: Listener,
  triggerListener?: TriggerListener,
) => {
  const subscribed = touchChannel(workflowId);
  subscribed.listeners.add(listener);
  if (triggerListener) {
    subscribed.triggerListeners ??= new Set();
    subscribed.triggerListeners.add(triggerListener);
  }

  return () => {
    if (triggerListener) subscribed.triggerListeners?.delete(triggerListener);
    const channel = channels.get(workflowId);
    channel?.listeners.delete(listener);
    if (channel && channel.listeners.size === 0 && channel.runs.size === 0) {
      channels.delete(workflowId);
    }
  };
};
