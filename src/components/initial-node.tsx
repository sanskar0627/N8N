"use client";

import { PlusIcon } from "lucide-react";
import { memo } from "react";
import { PlaceholderNode } from "@/components/react-flow/placeholder-node";
import { useEditor } from "@/features/editor/context";

export const InitialNode = memo(() => {
  const { openPicker } = useEditor();

  return (
    <PlaceholderNode onClick={() => openPicker()}>
      <PlusIcon aria-hidden className="size-6" />
      <span className="absolute top-full left-1/2 mt-2 w-48 -translate-x-1/2 text-center">
        <span className="block text-sm font-medium text-foreground">
          Add a trigger
        </span>
        <span className="block text-xs text-muted-foreground">
          Choose what starts this workflow
        </span>
      </span>
    </PlaceholderNode>
  );
});

InitialNode.displayName = "InitialNode";
