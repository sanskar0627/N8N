"use client";

import { FlaskConicalIcon, Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/features/editor/context";
import { useRunWorkflow } from "@/features/editor/hooks/use-run-workflow";
import { NodeType } from "@/generated/prisma/enums";

export const ExecuteWorkflowButton = () => {
  const { start, isRunning } = useRunWorkflow();

  return (
    <Button size="lg" onClick={start} disabled={isRunning}>
      {isRunning ? (
        <Loader2Icon aria-hidden className="size-4 animate-spin" />
      ) : (
        <FlaskConicalIcon aria-hidden className="size-4" />
      )}
      {isRunning ? "Running..." : "Execute workflow"}
    </Button>
  );
};

export const AutomaticRunNotice = ({
  triggerTypes,
}: {
  triggerTypes: readonly string[];
}) => {
  const { addNode } = useEditor();
  const causes = [
    triggerTypes.includes(NodeType.GOOGLE_FORM_TRIGGER) &&
      "someone submits your Google Form",
    triggerTypes.includes(NodeType.STRIPE_TRIGGER) && "Stripe sends an event",
  ].filter(Boolean);

  return (
    <div className="flex max-w-[calc(100vw-5rem)] flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-md border bg-background px-3 py-2 text-center text-sm shadow-sm">
      <span className="text-muted-foreground">
        {causes.length > 0
          ? `Runs when ${causes.join(" or ")}`
          : "Add a trigger to run this workflow"}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => addNode(NodeType.MANUAL_TRIGGER)}
      >
        Add manual trigger
      </Button>
    </div>
  );
};
