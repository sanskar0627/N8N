"use client";

import {
  type Edge,
  type Node,
  Panel,
  type ReactFlowInstance,
} from "@xyflow/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { NodeSelector } from "@/components/node-selector";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  EditorContext,
  type EditorContextValue,
  type NodeHint,
  NodeHintsContext,
} from "@/features/editor/context";
import {
  type AddNodeOptions,
  useWorkflowCanvas,
} from "@/features/editor/hooks/use-workflow-canvas";
import { getCanvasFingerprint } from "@/features/editor/lib/canvas-snapshot";
import {
  getNodeLabel,
  isTriggerType,
} from "@/features/editor/lib/node-catalog";
import { getNodeHints } from "@/features/editor/lib/node-hints";
import { RunStream } from "@/features/executions/lib/run-stream";
import { useSuspenseWorkflow } from "@/features/workflows/hooks/use-workflows";
import { NodeType } from "@/generated/prisma/enums";
import { EditorCanvas } from "./editor";
import { EditorHeader } from "./editor-header";
import {
  AutomaticRunNotice,
  ExecuteWorkflowButton,
} from "./execute-workflow-button";
import { UnsavedChangesGuard } from "./unsaved-changes-guard";

const loadNodeDialog = () => import("./node-dialog-host");
const NodeDialogHost = dynamic(
  () => loadNodeDialog().then((module) => module.NodeDialogHost),
  { ssr: false },
);

type OpenDialog = { nodeId: string; kind: "settings" | "test" };

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

const hasOpenDialog = () =>
  document.querySelector("[role=dialog], [role=alertdialog]") !== null;

const useNodeHints = (nodes: Node[], edges: Edge[]) => {
  const graphKey = getCanvasFingerprint({ nodes, edges }, { positions: false });
  const [cached, setCached] = useState<{
    key: string;
    hints: Record<string, NodeHint>;
  }>(() => ({ key: graphKey, hints: getNodeHints(nodes, edges) }));
  if (cached.key === graphKey) return cached.hints;

  const next = { key: graphKey, hints: getNodeHints(nodes, edges) };
  setCached(next);
  return next.hints;
};

const WorkflowEditorContent = ({ workflowId }: { workflowId: string }) => {
  const { data: workflow } = useSuspenseWorkflow(workflowId);
  const canvas = useWorkflowCanvas(workflowId, workflow);
  const { nodes, edges, isDirty, isSaving, actions } = canvas;
  const [stream] = useState(() => new RunStream(workflowId));
  const hints = useNodeHints(nodes, edges);

  const [picker, setPicker] = useState<AddNodeOptions | null>(null);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const flowRef = useRef<ReactFlowInstance<Node, Edge> | null>(null);

  useEffect(() => stream.connect(), [stream]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") stream.wake();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, [stream]);

  useEffect(() => {
    const timer = setTimeout(() => void loadNodeDialog(), 1_500);
    return () => clearTimeout(timer);
  }, []);

  const reveal = useCallback((node: Node) => {
    const flow = flowRef.current;
    const pane = document.querySelector(".react-flow");
    if (!flow || !pane) return;
    const { x, y } = flow.flowToScreenPosition(node.position);
    const bounds = pane.getBoundingClientRect();
    const margin = 120;
    if (
      x > bounds.left + 60 &&
      x < bounds.right - margin &&
      y > bounds.top + 60 &&
      y < bounds.bottom - margin
    ) {
      return;
    }
    const isReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    flow.setCenter(node.position.x + 30, node.position.y + 30, {
      zoom: flow.getZoom(),
      duration: isReduced ? 0 : 200,
    });
  }, []);

  const addNode = useCallback<EditorContextValue["addNode"]>(
    (type, options) => {
      const node = actions.addNode(type, options);
      if (node) requestAnimationFrame(() => reveal(node));
      return node;
    },
    [actions, reveal],
  );

  const openPicker = useCallback(
    (options: AddNodeOptions = {}) => setPicker(options),
    [],
  );
  const openSettings = useCallback(
    (nodeId: string) => setDialog({ nodeId, kind: "settings" }),
    [],
  );
  const openTest = useCallback(
    (nodeId: string) => setDialog({ nodeId, kind: "test" }),
    [],
  );

  const saveWithFeedback = useCallback(async () => {
    const result = await actions.save();
    if (result.ok) {
      toast.success("Workflow saved", { id: "workflow-saved" });
    } else {
      toast.error("Couldn't save this workflow", {
        id: "workflow-saved",
        description: result.error,
      });
    }
  }, [actions]);

  const context = useMemo<EditorContextValue>(
    () => ({
      ...actions,
      addNode,
      workflowId,
      stream,
      openPicker,
      openSettings,
      openTest,
      saveWithFeedback,
    }),
    [
      actions,
      addNode,
      openPicker,
      openSettings,
      openTest,
      saveWithFeedback,
      stream,
      workflowId,
    ],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isCommand = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (isCommand && key === "s") {
        event.preventDefault();
        if (!event.repeat && !hasOpenDialog()) saveWithFeedback();
        return;
      }
      if (isTyping(event.target) || hasOpenDialog()) return;

      if (isCommand && key === "z") {
        event.preventDefault();
        if (event.shiftKey) actions.redo();
        else actions.undo();
        return;
      }
      if (isCommand && key === "y") {
        event.preventDefault();
        actions.redo();
        return;
      }

      const target = event.target instanceof Element ? event.target : null;
      const isOnCanvas =
        target === document.body || Boolean(target?.closest(".react-flow"));
      if (!isOnCanvas) return;

      if (isCommand && key === "d") {
        event.preventDefault();
        const selected = actions
          .getCanvas()
          .nodes.filter((node) => node.selected);
        if (selected.length === 1) actions.duplicateNode(selected[0].id);
        return;
      }
      if (key === "delete" || key === "backspace") {
        event.preventDefault();
        actions.removeSelection();
        return;
      }
      if (key === "enter" && target?.classList.contains("react-flow__node")) {
        const nodeId = target.getAttribute("data-id");
        const node = actions
          .getCanvas()
          .nodes.find((candidate) => candidate.id === nodeId);
        if (
          node &&
          node.type !== NodeType.INITIAL &&
          node.type !== NodeType.MANUAL_TRIGGER
        ) {
          event.preventDefault();
          openSettings(node.id);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [actions, saveWithFeedback, openSettings]);

  const types = nodes.flatMap((node) => (node.type ? [node.type] : []));
  const isEmpty = types.every((type) => type === NodeType.INITIAL);
  const pickerSource = nodes.find((node) => node.id === picker?.sourceId);

  return (
    <EditorContext value={context}>
      <TooltipProvider delayDuration={300}>
        <div className="flex min-h-0 flex-1 flex-col">
          <EditorHeader
            workflowId={workflowId}
            isDirty={isDirty}
            isSaving={isSaving}
            onSave={saveWithFeedback}
          />
          <div className="min-h-0 flex-1">
            <NodeHintsContext value={hints}>
              <EditorCanvas
                nodes={nodes}
                edges={edges}
                canUndo={canvas.canUndo}
                canRedo={canvas.canRedo}
                onNodesChange={canvas.onNodesChange}
                onEdgesChange={canvas.onEdgesChange}
                onDragStart={canvas.onDragStart}
                onDragStop={canvas.onDragStop}
                flowRef={flowRef}
              >
                {!isEmpty && (
                  <Panel position="bottom-center">
                    {types.includes(NodeType.MANUAL_TRIGGER) ? (
                      <ExecuteWorkflowButton />
                    ) : (
                      <AutomaticRunNotice
                        triggerTypes={types.filter(isTriggerType)}
                      />
                    )}
                  </Panel>
                )}
              </EditorCanvas>
            </NodeHintsContext>
          </div>
        </div>

        <NodeSelector
          open={picker !== null}
          onOpenChange={(open) => {
            if (!open) setPicker(null);
          }}
          existingTypes={types}
          afterLabel={pickerSource && getNodeLabel(pickerSource.type)}
          onSelect={(type) => {
            const options = picker ?? {};
            setPicker(null);
            addNode(type, options);
          }}
        />
        {dialog && (
          <NodeDialogHost
            key={`${dialog.kind}-${dialog.nodeId}`}
            nodeId={dialog.nodeId}
            kind={dialog.kind}
            onClose={() => setDialog(null)}
          />
        )}
        <UnsavedChangesGuard isDirty={isDirty} />
      </TooltipProvider>
    </EditorContext>
  );
};

export const WorkflowEditor = ({ workflowId }: { workflowId: string }) => (
  <WorkflowEditorContent key={workflowId} workflowId={workflowId} />
);
