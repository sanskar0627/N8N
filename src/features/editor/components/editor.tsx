"use client";

import {
  Background,
  type Connection,
  ControlButton,
  Controls,
  type Edge,
  type EdgeTypes,
  type FinalConnectionState,
  type FitViewOptions,
  MarkerType,
  MiniMap,
  type Node,
  Panel,
  ReactFlow,
  type ReactFlowInstance,
} from "@xyflow/react";
import { PlusIcon, Redo2Icon, Undo2Icon } from "lucide-react";
import {
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useMemo,
} from "react";
import { toast } from "sonner";
import { ErrorView, LoadingView } from "@/components/entity-components";
import { Button } from "@/components/ui/button";
import { nodeComponents } from "@/config/node-components";
import { useEditor } from "@/features/editor/context";
import type { useWorkflowCanvas } from "@/features/editor/hooks/use-workflow-canvas";
import { withEdgeLabels } from "@/features/editor/lib/edge-labels";
import { getConnectionProblem } from "@/features/editor/lib/graph";
import { GRID } from "@/features/editor/lib/placement";
import { getStepLabel } from "@/features/editor/lib/step-name";
import { getBranch } from "@/features/executions/lib/branches";
import { StepEdge } from "./step-edge";

import "@xyflow/react/dist/style.css";

export const EditorLoading = () => {
  return <LoadingView message="Opening workflow..." />;
};

export const EditorError = () => {
  return (
    <ErrorView message="Couldn't open this workflow. Reload the page to try again." />
  );
};

const snapGrid: [number, number] = [GRID, GRID];
const edgeTypes = { default: StepEdge } satisfies EdgeTypes;
const defaultEdgeOptions = {
  markerEnd: { type: MarkerType.ArrowClosed, color: "#94a3b8" },
};
const fitViewOptions: FitViewOptions = {
  maxZoom: 1.2,
  padding: { top: 0.3, bottom: 0.3, left: "40px", right: "110px" },
};
const initialFitViewOptions = { ...fitViewOptions, minZoom: 0.6 };

const START_MARGIN = 48;

const showFirstStep = (flow: ReactFlowInstance<Node, Edge>) => {
  const { x, y, zoom } = flow.getViewport();
  const { x: firstX } = flow.getNodesBounds(flow.getNodes());
  if (x + firstX * zoom >= START_MARGIN) return;
  flow.setViewport({ x: START_MARGIN - firstX * zoom, y, zoom });
};

const isPlainStepClick = (event: ReactMouseEvent) => {
  if (event.shiftKey || event.metaKey || event.ctrlKey) return false;
  const target = event.target instanceof Element ? event.target : null;
  return Boolean(
    target?.closest(".react-flow__node") &&
      !target.closest("button, input, [data-step-label], .react-flow__handle"),
  );
};

type CanvasProps = Pick<
  ReturnType<typeof useWorkflowCanvas>,
  | "nodes"
  | "edges"
  | "canUndo"
  | "canRedo"
  | "onNodesChange"
  | "onEdgesChange"
  | "onDragStart"
  | "onDragStop"
> & {
  onStepClick: (node: Node) => void;
  flowRef: RefObject<ReactFlowInstance<Node, Edge> | null>;
  children?: ReactNode;
};

export const EditorCanvas = ({
  nodes,
  edges,
  canUndo,
  canRedo,
  onNodesChange,
  onEdgesChange,
  onStepClick,
  onDragStart,
  onDragStop,
  flowRef,
  children,
}: CanvasProps) => {
  const { connect, getCanvas, openPicker, undo, redo } = useEditor();

  const namesKey = JSON.stringify(
    nodes.map((node) => [node.id, getStepLabel(node)]),
  );
  const labelledEdges = useMemo(
    () => withEdgeLabels(edges, new Map(JSON.parse(namesKey))),
    [edges, namesKey],
  );

  const isValidConnection = useCallback(
    (connection: Edge | Connection) => {
      const canvas = getCanvas();
      return !getConnectionProblem(connection, canvas.nodes, canvas.edges);
    },
    [getCanvas],
  );

  const handleConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
      if (state.isValid || !state.fromNode || !state.fromHandle) return;
      const isFromSource = state.fromHandle.type === "source";

      if (state.toNode) {
        const canvas = getCanvas();
        const problem = getConnectionProblem(
          isFromSource
            ? {
                source: state.fromNode.id,
                target: state.toNode.id,
                sourceHandle: state.fromHandle.id,
              }
            : {
                source: state.toNode.id,
                target: state.fromNode.id,
                sourceHandle: state.toHandle?.id,
              },
          canvas.nodes,
          canvas.edges,
        );
        if (problem) toast.error(problem, { id: "connection-problem" });
        return;
      }
      const flow = flowRef.current;
      if (isFromSource && flow) {
        const pointer =
          "changedTouches" in event ? event.changedTouches[0] : event;
        const { x, y } = flow.screenToFlowPosition({
          x: pointer.clientX,
          y: pointer.clientY,
        });
        openPicker({
          sourceId: state.fromNode.id,
          branch: getBranch(state.fromNode.type, state.fromHandle.id),
          position: { x, y: y - 30 },
        });
      }
    },
    [flowRef, getCanvas, openPicker],
  );

  return (
    <div className="size-full">
      <ReactFlow
        nodes={nodes}
        edges={labelledEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={connect}
        onConnectEnd={handleConnectEnd}
        isValidConnection={isValidConnection}
        onNodeClick={(event, node) => {
          if (isPlainStepClick(event)) onStepClick(node);
        }}
        onNodeDragStart={onDragStart}
        onNodeDragStop={onDragStop}
        onSelectionDragStart={onDragStart}
        onSelectionDragStop={onDragStop}
        onInit={(instance) => {
          flowRef.current = instance;
          requestAnimationFrame(() => showFirstStep(instance));
        }}
        nodeTypes={nodeComponents}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={defaultEdgeOptions}
        deleteKeyCode={null}
        zoomOnDoubleClick={false}
        minZoom={0.25}
        snapToGrid
        snapGrid={snapGrid}
        fitView
        fitViewOptions={initialFitViewOptions}
      >
        <Background gap={22} size={1.4} color="#c8cdd6" />
        <Controls fitViewOptions={fitViewOptions} showInteractive={false}>
          <ControlButton
            onClick={undo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo (Ctrl/Cmd+Z)"
          >
            <Undo2Icon className="fill-none! in-disabled:opacity-35" />
          </ControlButton>
          <ControlButton
            onClick={redo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo (Ctrl/Cmd+Shift+Z)"
          >
            <Redo2Icon className="fill-none! in-disabled:opacity-35" />
          </ControlButton>
        </Controls>
        <MiniMap
          pannable
          zoomable
          ariaLabel="Overview of the workflow"
          className="hidden! md:block!"
        />
        <Panel position="top-right">
          <Button
            type="button"
            variant="outline"
            onClick={() => openPicker()}
            className="bg-background pointer-coarse:h-10"
          >
            <PlusIcon aria-hidden />
            Add step
          </Button>
        </Panel>
        {children}
      </ReactFlow>
    </div>
  );
};
