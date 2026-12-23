"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  initialRunState,
  type NodeRunState,
  type RunState,
} from "@/features/executions/lib/run-state";
import type { RunStream } from "@/features/executions/lib/run-stream";

const getServerState = () => initialRunState;

export const useRunState = (stream: RunStream): RunState =>
  useSyncExternalStore(stream.subscribe, stream.getState, getServerState);

export const useNodeStatus = (
  stream: RunStream,
  nodeId: string,
): NodeRunState | undefined => {
  const getStatus = useCallback(
    () => stream.getState().nodes[nodeId],
    [stream, nodeId],
  );
  return useSyncExternalStore(stream.subscribe, getStatus, () => undefined);
};
