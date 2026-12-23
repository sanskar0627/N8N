import { type Branch, isBranch } from "./branches";
import { withoutStepPrefix } from "./step-summary";

export type NodeRunStatus = "loading" | "success" | "error" | "skipped";
export type RunStatus = "RUNNING" | "SUCCESS" | "FAILED";

export type RunEvent =
  | {
      type: "node";
      executionId: string;
      nodeId: string;
      status: NodeRunStatus;
      error?: string;
      branch?: Branch;
    }
  | {
      type: "execution";
      executionId: string;
      status: RunStatus;
      error?: string;
    };

export type NodeRunState = {
  status: NodeRunStatus;
  error?: string;
  branch?: Branch;
};

export type RunState = {
  executionId: string | null;
  status: RunStatus | null;
  error?: string;
  nodes: Readonly<Record<string, NodeRunState>>;
  superseded: readonly string[];
};

export const initialRunState: RunState = {
  executionId: null,
  status: null,
  nodes: {},
  superseded: [],
};

const NODE_STATUSES = new Set<unknown>([
  "loading",
  "success",
  "error",
  "skipped",
]);
const RUN_STATUSES = new Set<unknown>(["RUNNING", "SUCCESS", "FAILED"]);

export const parseRunEvent = (raw: string): RunEvent | null => {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;

  const event = value as Record<string, unknown>;
  if (typeof event.executionId !== "string" || !event.executionId) return null;
  const error = typeof event.error === "string" ? event.error : undefined;

  if (event.type === "node") {
    if (typeof event.nodeId !== "string" || !NODE_STATUSES.has(event.status)) {
      return null;
    }
    return {
      type: "node",
      executionId: event.executionId,
      nodeId: event.nodeId,
      status: event.status as NodeRunStatus,
      error: error && withoutStepPrefix(error),
      ...(isBranch(event.branch) ? { branch: event.branch } : {}),
    };
  }
  if (event.type === "execution" && RUN_STATUSES.has(event.status)) {
    return {
      type: "execution",
      executionId: event.executionId,
      status: event.status as RunStatus,
      error,
    };
  }
  return null;
};

export const getRunWarnings = (output: unknown): string[] => {
  if (!output || typeof output !== "object" || !("_warnings" in output)) {
    return [];
  }
  const warnings = output._warnings;
  return Array.isArray(warnings)
    ? warnings.filter((warning) => typeof warning === "string")
    : [];
};

const startRun = (state: RunState, executionId: string): RunState => ({
  executionId,
  status: "RUNNING",
  nodes: {},
  superseded: state.executionId
    ? [...state.superseded, state.executionId].slice(-20)
    : state.superseded,
});

export const applyRunEvent = (state: RunState, event: RunEvent): RunState => {
  if (state.superseded.includes(event.executionId)) return state;

  const current =
    state.executionId === event.executionId
      ? state
      : startRun(state, event.executionId);
  const isFinished = current.status !== "RUNNING";

  if (event.type === "node") {
    const previous = current.nodes[event.nodeId];
    if (
      event.status === "loading" &&
      (isFinished ||
        previous?.status === "success" ||
        previous?.status === "skipped")
    ) {
      return current;
    }
    if (previous?.status === event.status && previous.error === event.error) {
      return current;
    }
    return {
      ...current,
      nodes: {
        ...current.nodes,
        [event.nodeId]: {
          status: event.status,
          error: event.error,
          ...(event.branch ? { branch: event.branch } : {}),
        },
      },
    };
  }

  if (event.status === "RUNNING" || isFinished) return current;

  return {
    ...current,
    status: event.status,
    error: event.error,
    nodes: Object.fromEntries(
      Object.entries(current.nodes).filter(
        ([, node]) => node.status !== "loading",
      ),
    ),
  };
};
