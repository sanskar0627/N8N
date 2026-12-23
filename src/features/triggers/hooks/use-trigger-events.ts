"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEditor } from "@/features/editor/context";
import type { TriggerSample } from "@/features/triggers/lib/sample";
import { useTRPC } from "@/trpc/client";

export type ReceivedEvent = {
  receivedAt: string;
  sample: TriggerSample | null;
  isTest: boolean | null;
};

export const useTriggerEvents = (nodeId: string) => {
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

  return { received, connectedAt, setConnectedAt, accept, checkLastEvent };
};
