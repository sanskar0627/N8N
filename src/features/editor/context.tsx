"use client";

import { createContext, useContext } from "react";
import type { RunStream } from "@/features/executions/lib/run-stream";
import type {
  AddNodeOptions,
  CanvasActions,
} from "./hooks/use-workflow-canvas";

export type EditorContextValue = CanvasActions & {
  workflowId: string;
  stream: RunStream;
  openPicker: (options?: AddNodeOptions) => void;
  openSettings: (nodeId: string) => void;
  openTest: (nodeId: string) => void;
  saveWithFeedback: () => Promise<void>;
};

export const EditorContext = createContext<EditorContextValue | null>(null);

export const useEditor = () => {
  const value = useContext(EditorContext);
  if (!value) throw new Error("useEditor must be used inside the editor");
  return value;
};

export type NodeHint = {
  tone: "warning" | "muted";
  message: string;
};

export const NodeHintsContext = createContext<
  Readonly<Record<string, NodeHint>>
>({});

export const useNodeHint = (nodeId: string): NodeHint | undefined =>
  useContext(NodeHintsContext)[nodeId];
