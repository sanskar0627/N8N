"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useEditor } from "@/features/editor/context";
import { getRunBlocker } from "@/features/editor/lib/graph";
import { isTriggerType } from "@/features/editor/lib/node-catalog";
import { useRunState } from "@/features/executions/hooks/use-node-status";
import {
  getRunWarnings,
  type RunStatus,
} from "@/features/executions/lib/run-state";
import { useExecuteWorkflow } from "@/features/workflows/hooks/use-workflows";
import { useTRPC } from "@/trpc/client";

const POLL_INTERVAL = 3_000;
const ABANDONED_AFTER = 35 * 60 * 1_000;

export const useRunWorkflow = () => {
  const { workflowId, stream, save, getCanvas, openSettings } = useEditor();
  const run = useRunState(stream);
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const router = useRouter();
  const executeWorkflow = useExecuteWorkflow();
  const execute = executeWorkflow.mutateAsync;

  const [isStarting, setIsStarting] = useState(false);
  const isStartingRef = useRef(false);
  const [trackedId, setTrackedId] = useState<string | null>(null);

  const liveId = run.status === "RUNNING" ? run.executionId : null;
  const activeId = trackedId ?? liveId;

  const { data: execution, isError } = useQuery({
    ...trpc.executions.getOne.queryOptions({ id: activeId ?? "" }),
    enabled: activeId !== null,
    refetchInterval: POLL_INTERVAL,
    staleTime: 0,
    retry: false,
  });

  const announce = useCallback(
    async (executionId: string, status: RunStatus, error?: string | null) => {
      const options = {
        id: `run-${workflowId}`,
        description: undefined,
        duration: undefined,
        action: {
          label: "View run",
          onClick: () => router.push(`/executions/${executionId}`),
        },
      };
      if (status === "SUCCESS") {
        const latest = trpc.executions.getOne.queryOptions({ id: executionId });
        await queryClient.cancelQueries({ queryKey: latest.queryKey });
        const finished = await queryClient
          .fetchQuery({ ...latest, staleTime: 0 })
          .catch(() => null);
        const warnings = getRunWarnings(finished?.output);
        if (warnings.length === 0) {
          toast.success("Workflow finished", options);
          return;
        }
        const remaining = warnings.length - 1;
        toast.warning("Workflow finished, but some data was missing", {
          ...options,
          description:
            remaining > 0
              ? `${warnings[0]} (and ${remaining} more)`
              : warnings[0],
          duration: 10_000,
        });
      } else {
        toast.error("Workflow failed", {
          ...options,
          description: error ?? undefined,
          duration: 10_000,
        });
      }
    },
    [queryClient, router, trpc, workflowId],
  );

  useEffect(() => {
    if (!execution || execution.id !== activeId) return;
    if (execution.status === "RUNNING") return;
    stream.dispatch({
      type: "execution",
      executionId: execution.id,
      status: execution.status,
      error: execution.error ?? undefined,
    });
  }, [activeId, execution, stream]);

  useEffect(() => {
    if (!trackedId) return;
    if (run.executionId === trackedId && run.status !== "RUNNING") {
      setTrackedId(null);
      if (run.status) announce(trackedId, run.status, run.error);
      return;
    }
    if (execution?.id === trackedId && execution.status !== "RUNNING") {
      setTrackedId(null);
      announce(trackedId, execution.status, execution.error);
      return;
    }
    if (isError) setTrackedId(null);
  }, [announce, execution, isError, run, trackedId]);

  const start = useCallback(
    async (testTriggerId?: string) => {
      if (isStartingRef.current) return;

      const canvas = getCanvas();
      const blocker = getRunBlocker(canvas.nodes, canvas.edges, testTriggerId);
      if (blocker) {
        const { nodeId } = blocker;
        const node = canvas.nodes.find((candidate) => candidate.id === nodeId);
        toast.error(blocker.message, {
          id: "run-blocked",
          action:
            node && !isTriggerType(node.type)
              ? { label: "Set up", onClick: () => openSettings(node.id) }
              : undefined,
        });
        return;
      }

      isStartingRef.current = true;
      setIsStarting(true);
      try {
        const saved = await save();
        if (!saved.ok) {
          toast.error("Couldn't save, so nothing was run", {
            id: "workflow-saved",
            description: saved.error,
            duration: 10_000,
            action: saved.action,
          });
          return;
        }
        const { executionId, testData } = await execute({
          id: workflowId,
          testTriggerId,
        });
        if (testData) {
          toast.info(
            testData === "last"
              ? "Trying it with the last data received"
              : "Trying it with example data",
            { id: "test-data" },
          );
        }
        stream.dispatch({
          type: "execution",
          executionId,
          status: "RUNNING",
        });
        stream.wake();
        setTrackedId(executionId);
      } catch (error) {
        toast.error("Couldn't run this workflow", {
          description: error instanceof Error ? error.message : undefined,
          duration: 10_000,
        });
      } finally {
        isStartingRef.current = false;
        setIsStarting(false);
      }
    },
    [execute, getCanvas, openSettings, save, stream, workflowId],
  );

  const isAbandoned =
    execution?.id === activeId &&
    execution?.status === "RUNNING" &&
    Date.now() - new Date(execution.startedAt).getTime() > ABANDONED_AFTER;

  return {
    start,
    isRunning: isStarting || (activeId !== null && !isAbandoned),
  };
};
