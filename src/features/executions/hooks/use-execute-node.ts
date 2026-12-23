"use client";

import { useMutation } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";

export const useExecuteNode = () => {
  const trpc = useTRPC();
  return useMutation(trpc.workflows.executeNode.mutationOptions({}));
};
