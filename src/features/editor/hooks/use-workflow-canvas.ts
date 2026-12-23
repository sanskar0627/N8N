"use client";

import { createId } from "@paralleldrive/cuid2";
import {
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type XYPosition,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  type CanvasSnapshot,
  getCanvasFingerprint,
  normalizeCanvas,
} from "@/features/editor/lib/canvas-snapshot";
import {
  clearDraft,
  readDraft,
  storeDraft,
} from "@/features/editor/lib/drafts";
import {
  createEdge,
  getConnectionProblem,
  getDownstreamIds,
  pickBranch,
} from "@/features/editor/lib/graph";
import {
  emptyHistory,
  type History,
  mapHistory,
  recordHistory,
  redoHistory,
  undoHistory,
} from "@/features/editor/lib/history";
import { getLiveData, withoutLiveData } from "@/features/editor/lib/live-data";
import {
  getNodeDefinition,
  isTriggerType,
  suggestVariableName,
} from "@/features/editor/lib/node-catalog";
import {
  findFreePosition,
  getPositionAfter,
  pickAnchor,
  planTrigger,
} from "@/features/editor/lib/placement";
import { serializeWorkflowCanvas } from "@/features/editor/lib/serialize-canvas";
import {
  getStepCopyName,
  getStepLabel,
  toStepNameData,
} from "@/features/editor/lib/step-name";
import { renameVariableInData } from "@/features/editor/lib/variables";
import { type Branch, getBranch } from "@/features/executions/lib/branches";
import { getTriggerVariableName } from "@/features/executions/lib/variable-name";
import {
  usePatchCachedNode,
  useUpdateWorkflow,
} from "@/features/workflows/hooks/use-workflows";
import { STORED_SECRET_FLAG } from "@/features/workflows/lib/stored-secret";
import { NodeType } from "@/generated/prisma/enums";

export type SaveResult = { ok: true } | { ok: false; error: string };

export type AddNodeOptions = {
  sourceId?: string;
  branch?: Branch | null;
  position?: XYPosition;
};

export const getTakenVariableNames = (
  nodes: readonly Node[],
  except?: string,
) =>
  nodes.flatMap((node) => {
    if (node.id === except) return [];
    const name = getTriggerVariableName(node.type) ?? node.data.variableName;
    return typeof name === "string" ? [name] : [];
  });

const selectOnly = (nodes: Node[], id: string) =>
  nodes.map((node) => {
    const selected = node.id === id;
    return Boolean(node.selected) === selected ? node : { ...node, selected };
  });

const patchNodeData = (
  canvas: CanvasSnapshot,
  id: string,
  change: (data: Record<string, unknown>) => Record<string, unknown>,
): CanvasSnapshot =>
  canvas.nodes.some((node) => node.id === id)
    ? {
        ...canvas,
        nodes: canvas.nodes.map((node) =>
          node.id === id ? { ...node, data: change(node.data) } : node,
        ),
      }
    : canvas;

const settle = (canvas: CanvasSnapshot): CanvasSnapshot => ({
  ...canvas,
  nodes: canvas.nodes.map((node) =>
    node.dragging ? { ...node, dragging: false } : node,
  ),
});

export const useWorkflowCanvas = (
  workflowId: string,
  workflow: CanvasSnapshot,
) => {
  const updateWorkflow = useUpdateWorkflow();
  const saveCanvas = updateWorkflow.mutateAsync;
  const patchCachedNode = usePatchCachedNode(workflowId);

  const [initial] = useState(() => {
    const server = normalizeCanvas(workflowId, workflow);
    const draft = readDraft(workflowId);
    return { server, canvas: draft ?? server, isDraft: Boolean(draft) };
  });

  const [canvas, setCanvas] = useState(initial.canvas);
  const canvasRef = useRef(initial.canvas);
  const [saved, setSaved] = useState(() => ({
    fingerprint: getCanvasFingerprint(initial.server),
  }));
  const savedCanvasRef = useRef(initial.server);
  const [fingerprint, setFingerprint] = useState(() =>
    getCanvasFingerprint(initial.canvas),
  );
  const [isSaving, setIsSaving] = useState(false);
  const saveInFlight = useRef<Promise<SaveResult> | null>(null);

  const historyRef = useRef<History<CanvasSnapshot>>(emptyHistory());
  const [historyState, setHistoryState] = useState({
    canUndo: false,
    canRedo: false,
  });
  const dragStart = useRef<CanvasSnapshot | null>(null);

  const apply = useCallback((next: CanvasSnapshot) => {
    canvasRef.current = next;
    setCanvas(next);
  }, []);

  const setHistory = useCallback((history: History<CanvasSnapshot>) => {
    historyRef.current = history;
    setHistoryState((state) => {
      const canUndo = history.past.length > 0;
      const canRedo = history.future.length > 0;
      return state.canUndo === canUndo && state.canRedo === canRedo
        ? state
        : { canUndo, canRedo };
    });
  }, []);

  const commit = useCallback(
    (next: CanvasSnapshot, key: string | null = null) => {
      setHistory(
        recordHistory(historyRef.current, settle(canvasRef.current), key),
      );
      apply(normalizeCanvas(workflowId, next));
    },
    [apply, setHistory, workflowId],
  );

  const markSaved = useCallback((next: CanvasSnapshot) => {
    savedCanvasRef.current = next;
    setSaved({ fingerprint: getCanvasFingerprint(next) });
  }, []);

  const patchEverywhere = useCallback(
    (
      id: string,
      change: (data: Record<string, unknown>) => Record<string, unknown>,
    ) => {
      const patch = (state: CanvasSnapshot) => patchNodeData(state, id, change);
      historyRef.current = mapHistory(historyRef.current, patch);
      markSaved(patch(savedCanvasRef.current));
      apply(patch(canvasRef.current));
    },
    [apply, markSaved],
  );

  const hasUnsavedChanges = useCallback(
    () =>
      getCanvasFingerprint(canvasRef.current) !==
      getCanvasFingerprint(savedCanvasRef.current),
    [],
  );

  useEffect(() => {
    if (canvas.nodes.some((node) => node.dragging)) return;
    setFingerprint(getCanvasFingerprint(canvas));
  }, [canvas]);

  useEffect(() => {
    clearDraft(workflowId);
    return () => {
      if (hasUnsavedChanges())
        storeDraft(workflowId, settle(canvasRef.current));
    };
  }, [hasUnsavedChanges, workflowId]);

  useEffect(() => {
    if (initial.isDraft) {
      toast.info("Your unsaved changes are still here", {
        id: `draft-${workflowId}`,
      });
    }
  }, [initial, workflowId]);

  useEffect(() => {
    if (saveInFlight.current) return;
    const server = normalizeCanvas(workflowId, workflow);
    if (
      getCanvasFingerprint(server) ===
      getCanvasFingerprint(savedCanvasRef.current)
    ) {
      for (const { id, data } of server.nodes) {
        const live = getLiveData(data);
        const current = savedCanvasRef.current.nodes.find(
          (node) => node.id === id,
        );
        if (
          JSON.stringify(live) !== JSON.stringify(getLiveData(current?.data))
        ) {
          patchEverywhere(id, (old) => ({ ...withoutLiveData(old), ...live }));
        }
      }
      return;
    }

    const adopt = () => {
      setHistory(emptyHistory());
      markSaved(server);
      apply(server);
    };
    if (!hasUnsavedChanges()) {
      adopt();
      return;
    }
    toast.warning("This workflow was also changed somewhere else", {
      id: `conflict-${workflowId}`,
      description: "Saving will replace those changes with yours.",
      duration: 15_000,
      action: { label: "Load theirs", onClick: adopt },
    });
  }, [
    apply,
    hasUnsavedChanges,
    markSaved,
    patchEverywhere,
    setHistory,
    workflow,
    workflowId,
  ]);

  const save = useCallback(async (): Promise<SaveResult> => {
    while (saveInFlight.current) await saveInFlight.current;
    if (!hasUnsavedChanges()) return { ok: true };

    const snapshot = canvasRef.current;
    const previousIds = new Set(
      savedCanvasRef.current.nodes.map((node) => node.id),
    );
    const request = saveCanvas({
      id: workflowId,
      ...serializeWorkflowCanvas(snapshot.nodes, snapshot.edges),
    }).then(
      (): SaveResult => {
        markSaved(snapshot);
        for (const { id, data } of snapshot.nodes) {
          if (
            !previousIds.has(id) &&
            Object.keys(getLiveData(data)).length > 0
          ) {
            patchEverywhere(id, withoutLiveData);
          }
        }
        return { ok: true };
      },
      (error): SaveResult => ({
        ok: false,
        error: error instanceof Error ? error.message : "Something went wrong",
      }),
    );

    saveInFlight.current = request;
    setIsSaving(true);
    const result = await request;
    saveInFlight.current = null;
    setIsSaving(false);
    return result;
  }, [hasUnsavedChanges, markSaved, patchEverywhere, saveCanvas, workflowId]);

  const discardChanges = useCallback(() => {
    setHistory(emptyHistory());
    apply(savedCanvasRef.current);
  }, [apply, setHistory]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const current = canvasRef.current;
      const isNudge =
        !dragStart.current &&
        changes.some((change) => change.type === "position" && change.position);
      if (isNudge) {
        setHistory(recordHistory(historyRef.current, settle(current), "nudge"));
      }
      apply({ ...current, nodes: applyNodeChanges(changes, current.nodes) });
    },
    [apply, setHistory],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      const current = canvasRef.current;
      apply({ ...current, edges: applyEdgeChanges(changes, current.edges) });
    },
    [apply],
  );

  const onDragStart = useCallback(() => {
    dragStart.current = settle(canvasRef.current);
  }, []);

  const onDragStop = useCallback(() => {
    const before = dragStart.current;
    dragStart.current = null;
    if (
      before &&
      getCanvasFingerprint(before) !== getCanvasFingerprint(canvasRef.current)
    ) {
      setHistory(recordHistory(historyRef.current, before));
    }
  }, [setHistory]);

  const connect = useCallback(
    (connection: Pick<Connection, "source" | "target" | "sourceHandle">) => {
      const { nodes, edges } = canvasRef.current;
      const problem = getConnectionProblem(connection, nodes, edges);
      if (problem) {
        toast.error(problem);
        return;
      }
      const { source, target, sourceHandle } = connection;
      const sourceType = nodes.find((node) => node.id === source)?.type;
      const branch = getBranch(sourceType, sourceHandle);
      commit({ nodes, edges: [...edges, createEdge(source, target, branch)] });
    },
    [commit],
  );

  const addNode = useCallback(
    (type: NodeType, options: AddNodeOptions = {}): Node | null => {
      const steps = canvasRef.current.nodes.filter(
        (node) => node.type !== NodeType.INITIAL,
      );
      const { edges } = canvasRef.current;

      if (
        type === NodeType.MANUAL_TRIGGER &&
        steps.some((node) => node.type === type)
      ) {
        toast.error("A workflow can only have one manual trigger");
        return null;
      }

      const id = createId();
      let position: XYPosition = { x: 0, y: 0 };
      let edge: Edge | undefined;

      if (isTriggerType(type)) {
        const plan = planTrigger(steps, edges);
        position = plan.position;
        if (plan.targetId) edge = createEdge(id, plan.targetId);
      } else {
        const anchor = options.sourceId
          ? steps.find((node) => node.id === options.sourceId)
          : pickAnchor(steps, edges);
        if (anchor) {
          const branch = options.branch ?? pickBranch(anchor, edges);
          position = getPositionAfter(anchor, steps, branch);
          edge = createEdge(anchor.id, id, branch);
        }
        if (options.position) {
          position = findFreePosition(options.position, steps);
        }
      }

      const node: Node = { id, type, position, data: {}, selected: true };
      commit({
        nodes: selectOnly([...steps, node], id),
        edges: edge ? [...edges, edge] : edges,
      });
      return node;
    },
    [commit],
  );

  const duplicateNode = useCallback(
    (id: string) => {
      const { nodes, edges } = canvasRef.current;
      const original = nodes.find((node) => node.id === id);
      if (!original || !original.type || isTriggerType(original.type)) return;

      const copyId = createId();
      const data = structuredClone(original.data);
      delete data[STORED_SECRET_FLAG];
      Object.assign(data, toStepNameData(getStepCopyName(original)));
      if (typeof data.variableName === "string" && data.variableName) {
        data.variableName = suggestVariableName(
          data.variableName,
          getTakenVariableNames(nodes),
        );
      }
      const copy: Node = {
        id: copyId,
        type: original.type,
        position: findFreePosition(
          { x: original.position.x, y: original.position.y },
          nodes,
        ),
        data,
      };
      const incoming = edges
        .filter((edge) => edge.target === id)
        .map((edge) => {
          const source = nodes.find((node) => node.id === edge.source);
          return createEdge(
            edge.source,
            copyId,
            getBranch(source?.type, edge.sourceHandle),
          );
        });
      commit({
        nodes: selectOnly([...nodes, copy], copyId),
        edges: [...edges, ...incoming],
      });
    },
    [commit],
  );

  const remove = useCallback(
    ({
      nodeIds = [],
      edgeIds = [],
    }: {
      nodeIds?: string[];
      edgeIds?: string[];
    }) => {
      const { nodes, edges } = canvasRef.current;
      const goneNodes = new Set(
        nodes
          .filter(
            (node) =>
              nodeIds.includes(node.id) && node.type !== NodeType.INITIAL,
          )
          .map((node) => node.id),
      );
      const goneEdges = new Set(edgeIds);
      if (goneNodes.size === 0 && goneEdges.size === 0) return;

      commit({
        nodes: nodes.filter((node) => !goneNodes.has(node.id)),
        edges: edges.filter(
          (edge) =>
            !goneEdges.has(edge.id) &&
            !goneNodes.has(edge.source) &&
            !goneNodes.has(edge.target),
        ),
      });
    },
    [commit],
  );

  const removeSelection = useCallback(() => {
    const { nodes, edges } = canvasRef.current;
    remove({
      nodeIds: nodes.filter((node) => node.selected).map((node) => node.id),
      edgeIds: edges.filter((edge) => edge.selected).map((edge) => edge.id),
    });
  }, [remove]);

  const updateNodeData = useCallback(
    (id: string, values: Record<string, unknown>) => {
      const { nodes, edges } = canvasRef.current;
      const node = nodes.find((candidate) => candidate.id === id);
      if (!node) return;

      const from = node.data.variableName;
      const to = values.variableName;
      const isRenamed =
        typeof from === "string" &&
        typeof to === "string" &&
        from !== "" &&
        from !== to;
      const downstream = isRenamed ? getDownstreamIds(id, edges) : new Set();
      const followed: string[] = [];

      const next = nodes.map((candidate) => {
        if (candidate.id === id) {
          return { ...candidate, data: { ...candidate.data, ...values } };
        }
        if (isRenamed && downstream.has(candidate.id)) {
          const data = renameVariableInData(candidate.data, from, to);
          if (data) {
            followed.push(getStepLabel(candidate));
            return { ...candidate, data };
          }
        }
        return candidate;
      });
      if (
        getCanvasFingerprint({ nodes: next, edges }) ===
        getCanvasFingerprint({ nodes, edges })
      ) {
        return;
      }
      commit({ nodes: next, edges });

      if (followed.length > 0) {
        toast.info(`Also updated ${followed.join(", ")} to use {{${to}}}`);
      }
    },
    [commit],
  );

  const renameStep = useCallback(
    (id: string, name: string) => updateNodeData(id, toStepNameData(name)),
    [updateNodeData],
  );

  const patchSavedNode = useCallback(
    (id: string, values: Record<string, unknown>) => {
      patchEverywhere(id, (data) => ({ ...data, ...values }));
      patchCachedNode(id, values);
    },
    [patchCachedNode, patchEverywhere],
  );

  const undo = useCallback(() => {
    const step = undoHistory(historyRef.current, settle(canvasRef.current));
    if (!step) return;
    setHistory(step.history);
    apply(step.state);
  }, [apply, setHistory]);

  const redo = useCallback(() => {
    const step = redoHistory(historyRef.current, settle(canvasRef.current));
    if (!step) return;
    setHistory(step.history);
    apply(step.state);
  }, [apply, setHistory]);

  const getCanvas = useCallback(() => canvasRef.current, []);

  const isNodeSaved = useCallback(
    (id: string) => savedCanvasRef.current.nodes.some((node) => node.id === id),
    [],
  );

  const actions = useMemo(
    () => ({
      addNode,
      connect,
      discardChanges,
      duplicateNode,
      getCanvas,
      isNodeSaved,
      patchSavedNode,
      redo,
      remove,
      removeSelection,
      renameStep,
      save,
      undo,
      updateNodeData,
    }),
    [
      addNode,
      connect,
      discardChanges,
      duplicateNode,
      getCanvas,
      isNodeSaved,
      patchSavedNode,
      redo,
      remove,
      removeSelection,
      renameStep,
      save,
      undo,
      updateNodeData,
    ],
  );

  return {
    nodes: canvas.nodes,
    edges: canvas.edges,
    isDirty: fingerprint !== saved.fingerprint,
    isSaving,
    ...historyState,
    onNodesChange,
    onEdgesChange,
    onDragStart,
    onDragStop,
    actions,
  };
};

export type CanvasActions = ReturnType<typeof useWorkflowCanvas>["actions"];

export const getDefaultVariableName = (node: Node, nodes: readonly Node[]) => {
  const current = node.data.variableName;
  if (typeof current === "string" && current) return current;
  const base = getNodeDefinition(node.type)?.variableBase ?? "result";
  return suggestVariableName(base, getTakenVariableNames(nodes, node.id));
};
