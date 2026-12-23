"use client";

import { Loader2Icon } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/features/editor/context";

export const SavedStepGate = ({
  nodeId,
  children,
}: {
  nodeId: string;
  children: ReactNode;
}) => {
  const { isNodeSaved, save } = useEditor();
  const [isSaved, setIsSaved] = useState(() => isNodeSaved(nodeId));
  const [error, setError] = useState<string | null>(null);

  const saveStep = useCallback(async () => {
    setError(null);
    const result = await save();
    if (result.ok) setIsSaved(true);
    else setError(result.error);
  }, [save]);

  useEffect(() => {
    if (!isSaved) saveStep();
  }, [isSaved, saveStep]);

  if (isSaved) return children;

  return (
    <div
      aria-live="polite"
      className="flex min-h-48 flex-col items-center justify-center gap-3 p-6 text-center text-sm"
    >
      {error ? (
        <>
          <p className="font-medium">
            This step needs to be saved before it can receive events
          </p>
          <p className="text-muted-foreground">{error}</p>
          <Button type="button" variant="outline" onClick={saveStep}>
            Try again
          </Button>
        </>
      ) : (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Loader2Icon aria-hidden className="size-4 animate-spin" />
          Saving the workflow to create your webhook...
        </p>
      )}
    </div>
  );
};
