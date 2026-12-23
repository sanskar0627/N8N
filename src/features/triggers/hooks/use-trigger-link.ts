"use client";

import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { useEditor } from "@/features/editor/context";
import { STORED_SECRET_FLAG } from "@/features/workflows/lib/stored-secret";
import { useTRPC } from "@/trpc/client";
import { useTriggerEvents } from "./use-trigger-events";

export const useTriggerLink = (nodeId: string) => {
  const { workflowId, patchSavedNode } = useEditor();
  const trpc = useTRPC();
  const { received, connectedAt, setConnectedAt, accept, checkLastEvent } =
    useTriggerEvents(nodeId);

  const { mutate, data, error, isPending } = useMutation(
    trpc.triggers.getLink.mutationOptions({
      onSuccess: ({ sample, connectedAt: connected }) => {
        patchSavedNode(nodeId, {
          [STORED_SECRET_FLAG]: true,
          connectedAt: connected ?? undefined,
        });
        setConnectedAt(connected);
        if (sample) {
          accept({ receivedAt: sample.receivedAt, sample, isTest: null });
        }
      },
    }),
  );

  const load = useCallback(
    () => mutate({ workflowId, nodeId, rotate: false }),
    [mutate, nodeId, workflowId],
  );
  useEffect(() => load(), [load]);

  const rotate = useCallback(
    (options: { onSuccess: () => void; onError: (message: string) => void }) =>
      mutate(
        { workflowId, nodeId, rotate: true },
        {
          onSuccess: options.onSuccess,
          onError: (rotateError) => options.onError(rotateError.message),
        },
      ),
    [mutate, nodeId, workflowId],
  );

  return {
    secret: data?.secret,
    error: isPending ? null : error,
    isPending,
    received,
    connectedAt,
    load,
    rotate,
    checkLastEvent,
  };
};

export type TriggerLink = ReturnType<typeof useTriggerLink>;
