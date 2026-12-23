"use client";

import { createContext, type RefObject, useContext } from "react";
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
  startRename: (nodeId: string | null) => void;
  saveWithFeedback: () => Promise<void>;
  runWithTestData: (triggerId: string) => void;
  testRunRef: RefObject<((triggerId: string) => void) | null>;
};

export const EditorContext = createContext<EditorContextValue | null>(null);

export const useEditor = () => {
  const value = useContext(EditorContext);
  if (!value) throw new Error("useEditor must be used inside the editor");
  return value;
};

export const RenamingStepContext = createContext<string | null>(null);

export const useIsRenaming = (nodeId: string) =>
  useContext(RenamingStepContext) === nodeId;

export type NodeHint = {
  tone: "warning" | "muted";
  message: string;
};

export const NodeHintsContext = createContext<
  Readonly<Record<string, NodeHint>>
>({});

export const useNodeHint = (nodeId: string): NodeHint | undefined =>
  useContext(NodeHintsContext)[nodeId];
