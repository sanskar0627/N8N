"use client";

import type { Node } from "@xyflow/react";
import { FlaskConicalIcon, Loader2Icon } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEditor } from "@/features/editor/context";
import { useRunWorkflow } from "@/features/editor/hooks/use-run-workflow";
import { getNodeDefinition } from "@/features/editor/lib/node-catalog";
import { getStepLabel } from "@/features/editor/lib/step-name";
import { NodeType } from "@/generated/prisma/enums";
import { NodeIcon } from "./node-icon";

const TRIGGER_CAUSES: Partial<Record<string, string>> = {
  [NodeType.SCHEDULE_TRIGGER]: "on its schedule",
  [NodeType.WEBHOOK_TRIGGER]: "when your link is called",
  [NodeType.GITHUB_TRIGGER]: "when something happens on GitHub",
  [NodeType.GOOGLE_FORM_TRIGGER]: "when someone submits your Google Form",
  [NodeType.STRIPE_TRIGGER]: "when Stripe sends an event",
  [NodeType.TELEGRAM_TRIGGER]: "when your bot gets a message",
  [NodeType.RSS_TRIGGER]: "when the feed has something new",
  [NodeType.GITLAB_TRIGGER]: "when something happens on GitLab",
  [NodeType.SHOPIFY_TRIGGER]: "when something happens in your shop",
  [NodeType.TYPEFORM_TRIGGER]: "when someone finishes your Typeform",
  [NodeType.WORKFLOW_FAILED_TRIGGER]: "when another workflow fails",
};

const WAITING_STYLE =
  "aria-disabled:pointer-events-none aria-disabled:opacity-50";

const RunIcon = ({ isRunning }: { isRunning: boolean }) =>
  isRunning ? (
    <Loader2Icon aria-hidden className="size-4 animate-spin" />
  ) : (
    <FlaskConicalIcon aria-hidden className="size-4" />
  );

const Notice = ({
  message,
  children,
}: {
  message: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex w-max max-w-[calc(100vw-5rem)] flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-md border bg-background px-3 py-2 text-center text-sm shadow-sm">
    {message}
    {children}
  </div>
);

export const RunControls = ({ triggers }: { triggers: readonly Node[] }) => {
  const { addNode, testRunRef } = useEditor();
  const { start, isRunning } = useRunWorkflow();

  useEffect(() => {
    testRunRef.current = start;
    return () => {
      testRunRef.current = null;
    };
  }, [start, testRunRef]);

  if (triggers.length === 0) {
    return (
      <Notice
        message={
          <span className="text-muted-foreground">
            Add a trigger to run this workflow
          </span>
        }
      >
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => addNode(NodeType.MANUAL_TRIGGER)}
        >
          Add manual trigger
        </Button>
      </Notice>
    );
  }

  if (triggers.some((node) => node.type === NodeType.MANUAL_TRIGGER)) {
    return (
      <Button
        size="lg"
        aria-disabled={isRunning}
        onClick={() => {
          if (!isRunning) start();
        }}
        className={WAITING_STYLE}
      >
        <RunIcon isRunning={isRunning} />
        {isRunning ? "Running..." : "Run workflow"}
      </Button>
    );
  }

  const causes = [
    ...new Set(
      triggers.flatMap((node) => TRIGGER_CAUSES[node.type ?? ""] ?? []),
    ),
  ];
  const label = isRunning ? "Running..." : "Run with test data";

  return (
    <Notice
      message={
        <span className="text-muted-foreground max-sm:sr-only">
          {causes.length > 2
            ? `Runs on any of its ${triggers.length} triggers`
            : `Runs ${causes.join(" or ")}`}
        </span>
      }
    >
      {triggers.length === 1 ? (
        <Button
          type="button"
          size="sm"
          aria-disabled={isRunning}
          onClick={() => {
            if (!isRunning) start(triggers[0].id);
          }}
          className={WAITING_STYLE}
        >
          <RunIcon isRunning={isRunning} />
          {label}
        </Button>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" disabled={isRunning}>
              <RunIcon isRunning={isRunning} />
              {label}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center">
            {triggers.map((node) => (
              <DropdownMenuItem key={node.id} onSelect={() => start(node.id)}>
                <NodeIcon
                  icon={getNodeDefinition(node.type)?.icon ?? "cursor"}
                  size={16}
                />
                As {getStepLabel(node)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </Notice>
  );
};
