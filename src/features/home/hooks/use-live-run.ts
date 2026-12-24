"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useRunState } from "@/features/executions/hooks/use-node-status";
import {
  connectWhileVisible,
  RunStream,
} from "@/features/executions/lib/run-stream";
import { useExecuteWorkflow } from "@/features/workflows/hooks/use-workflows";
import type { Board } from "../lib/board-layout";

export const useLiveRun = ({ id, name, run, start, steps }: Board) => {
  const router = useRouter();
  const { mutateAsync: execute } = useExecuteWorkflow();
  const [stream] = useState(() => new RunStream(id));
  const [startedId, setStartedId] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const isBusy = useRef(false);
  const refreshedId = useRef<string | null>(null);
  const live = useRunState(stream);

  useEffect(() => connectWhileVisible(stream, document), [stream]);

  const isNewer = live.executionId !== null && live.executionId !== run?.id;
  const isLive = live.status === "RUNNING" || isNewer;
  const savedStatus = run?.id === startedId ? run?.status : null;
  const hasEnded =
    (live.executionId === startedId && live.status !== "RUNNING") ||
    (savedStatus !== null && savedStatus !== "RUNNING");
  const isRunning =
    isStarting ||
    (startedId !== null && !hasEnded) ||
    live.status === "RUNNING" ||
    (run?.status === "RUNNING" && live.executionId !== run.id);

  useEffect(() => {
    if (!live.executionId || live.status === "RUNNING") return;
    if (refreshedId.current === live.executionId) return;
    if (live.executionId === run?.id && run.status !== "RUNNING") return;
    refreshedId.current = live.executionId;
    router.refresh();
  }, [live.executionId, live.status, run?.id, run?.status, router]);

  useEffect(() => {
    if (!startedId || isRunning) return;
    setStartedId(null);
    const status = live.executionId === startedId ? live.status : savedStatus;
    const options = {
      id: `run-${id}`,
      action: {
        label: "View run",
        onClick: () => router.push(`/executions/${startedId}`),
      },
    };
    if (status === "FAILED") {
      toast.error(`"${name}" failed`, { ...options, description: live.error });
    } else {
      toast.success(`"${name}" finished`, options);
    }
  }, [id, isRunning, live, name, router, savedStatus, startedId]);

  const runNow = async () => {
    if (isBusy.current || isRunning || !start) return;
    isBusy.current = true;
    setIsStarting(true);
    try {
      const { executionId } = await execute({
        id,
        testTriggerId: start.triggerId,
      });
      stream.dispatch({ type: "execution", executionId, status: "RUNNING" });
      stream.wake();
      setStartedId(executionId);
    } catch (error) {
      toast.error("Couldn't run this workflow", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      isBusy.current = false;
      setIsStarting(false);
    }
  };

  return {
    runNow,
    isRunning,
    status: isRunning ? "RUNNING" : isLive ? live.status : run?.status,
    steps:
      isLive || isStarting
        ? steps.map((step) => ({
            ...step,
            status: live.nodes[step.id]?.status ?? null,
            note: live.nodes[step.id]?.error ?? "",
          }))
        : steps,
  };
};
