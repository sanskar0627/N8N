"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEditor } from "@/features/editor/context";
import type { TriggerSample } from "@/features/triggers/lib/sample";
import { STORED_SECRET_FLAG } from "@/features/workflows/lib/stored-secret";
import { useTRPC } from "@/trpc/client";

export type ReceivedEvent = {
  receivedAt: string;
  sample: TriggerSample | null;
  isTest: boolean | null;
};

export const useTriggerLink = (nodeId: string) => {
  const { workflowId, stream, patchSavedNode } = useEditor();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [received, setReceived] = useState<ReceivedEvent | null>(null);
  const [connectedAt, setConnectedAt] = useState<string | null>(null);
  const receivedAtRef = useRef("");

  const accept = useCallback((event: ReceivedEvent) => {
    if (event.receivedAt <= receivedAtRef.current) return;
    receivedAtRef.current = event.receivedAt;
    setReceived(event);
  }, []);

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

  useEffect(
    () =>
      stream.onTriggerEvent((event) => {
        if (event.nodeId !== nodeId) return;
        setConnectedAt((current) => current ?? event.receivedAt);
        if (event.isConnectionCheck) return;
        accept({
          receivedAt: event.receivedAt,
          sample: event.sample ?? null,
          isTest: event.isTest,
        });
      }),
    [accept, nodeId, stream],
  );

  const checkLastEvent = useCallback(async () => {
    const last = await queryClient.fetchQuery({
      ...trpc.triggers.getLastEvent.queryOptions({ workflowId, nodeId }),
      staleTime: 0,
    });
    if (last.connectedAt) setConnectedAt(last.connectedAt);
    if (last.sample) {
      patchSavedNode(nodeId, { sample: last.sample });
      accept({
        receivedAt: last.sample.receivedAt,
        sample: last.sample,
        isTest: null,
      });
    }
  }, [accept, nodeId, patchSavedNode, queryClient, trpc, workflowId]);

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
