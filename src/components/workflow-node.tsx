"use client";

import {
  type NodeProps,
  NodeToolbar,
  Position,
  useNodeConnections,
} from "@xyflow/react";
import {
  CopyIcon,
  type LucideIcon,
  PlayIcon,
  PlusIcon,
  SettingsIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { BaseHandle } from "@/components/react-flow/base-handle";
import { BaseNode } from "@/components/react-flow/base-node";
import { NodeStatusIndicator } from "@/components/react-flow/node-status-indicator";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { NodeIcon } from "@/features/editor/components/node-icon";
import { useEditor, useNodeHint } from "@/features/editor/context";
import { SOURCE_HANDLE, TARGET_HANDLE } from "@/features/editor/lib/graph";
import {
  getNodeDefinition,
  getNodeSummary,
  isTriggerType,
} from "@/features/editor/lib/node-catalog";
import { useNodeStatus } from "@/features/executions/hooks/use-node-status";
import { NodeType } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

const ToolbarButton = ({
  label,
  icon: Icon,
  className,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  className?: string;
  onClick: () => void;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={label}
        onClick={onClick}
        className="pointer-coarse:size-10"
      >
        <Icon className={cn("size-4", className)} />
      </Button>
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);

const withoutNodeName = (error: string) =>
  error.replace(/^[\w ]{1,30} node: /i, "");

const useHover = () => {
  const [isHovered, setIsHovered] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    isHovered,
    hoverProps: {
      onMouseEnter: () => {
        clearTimeout(timer.current);
        setIsHovered(true);
      },
      onMouseLeave: () => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setIsHovered(false), 150);
      },
    },
  };
};

export const WorkflowNode = memo(
  ({ id, type, data, selected, dragging }: NodeProps) => {
    const {
      stream,
      openPicker,
      openSettings,
      openTest,
      duplicateNode,
      remove,
    } = useEditor();
    const { isHovered, hoverProps } = useHover();
    const hint = useNodeHint(id);
    const run = useNodeStatus(stream, id);
    const nextSteps = useNodeConnections({ id, handleType: "source" });

    const definition = getNodeDefinition(type);
    if (!definition) return null;

    const isTrigger = isTriggerType(type);
    const hasSettings = type !== NodeType.MANUAL_TRIGGER;
    const pointerProps = {
      ...hoverProps,
      onDoubleClick: hasSettings ? () => openSettings(id) : undefined,
    };
    const variableName =
      typeof data.variableName === "string" ? data.variableName : "";
    const summary = getNodeSummary(type, data);
    const detail =
      run?.status === "error"
        ? withoutNodeName(run.error ?? "This step failed")
        : null;

    return (
      <div {...pointerProps}>
        <NodeToolbar
          isVisible={(isHovered || selected) && !dragging}
          offset={12}
          className="flex rounded-md border bg-background p-0.5 shadow-md"
          onDoubleClick={(event) => event.stopPropagation()}
        >
          {hasSettings && (
            <ToolbarButton
              label="Settings"
              icon={SettingsIcon}
              onClick={() => openSettings(id)}
            />
          )}
          {!isTrigger && (
            <>
              <ToolbarButton
                label="Test step"
                icon={PlayIcon}
                className="text-green-600"
                onClick={() => openTest(id)}
              />
              <ToolbarButton
                label="Duplicate"
                icon={CopyIcon}
                onClick={() => duplicateNode(id)}
              />
            </>
          )}
          <ToolbarButton
            label="Delete"
            icon={Trash2Icon}
            className="text-red-600"
            onClick={() => remove({ nodeIds: [id] })}
          />
        </NodeToolbar>

        <NodeStatusIndicator
          status={run?.status}
          className={isTrigger ? "rounded-l-[23px]" : undefined}
        >
          <BaseNode className={isTrigger ? "rounded-l-[20px]" : undefined}>
            <NodeIcon icon={definition.icon} size={24} />
            {hint?.tone === "warning" && !run && (
              <span className="absolute -top-2 -right-2 flex size-4.5 items-center justify-center rounded-full border-2 border-background bg-amber-500 text-white">
                <TriangleAlertIcon aria-hidden className="size-2.5 stroke-3" />
              </span>
            )}
          </BaseNode>
        </NodeStatusIndicator>

        {!isTrigger && (
          <BaseHandle
            id={TARGET_HANDLE}
            type="target"
            position={Position.Left}
          />
        )}
        <BaseHandle
          id={SOURCE_HANDLE}
          type="source"
          position={Position.Right}
        />
        {nextSteps.length === 0 && !dragging && (
          <button
            type="button"
            aria-label={`Add a step after ${definition.label}`}
            onClick={() => openPicker({ sourceId: id })}
            className="nodrag nopan absolute top-1/2 left-full ml-5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md border border-dashed border-gray-400 bg-card text-gray-500 outline-none transition-colors duration-150 before:absolute before:-inset-2 before:content-[''] hover:border-primary hover:text-primary focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <PlusIcon aria-hidden className="size-3.5" />
          </button>
        )}

        <div className="absolute top-full left-1/2 mt-2 w-40 -translate-x-1/2 text-center leading-tight">
          <p className="truncate text-sm font-medium">{definition.label}</p>
          {detail ? (
            <p title={detail} className="line-clamp-2 text-xs text-red-700">
              {detail}
            </p>
          ) : hint ? (
            <p
              className={cn(
                "line-clamp-2 text-xs",
                hint.tone === "warning"
                  ? "text-amber-700"
                  : "text-muted-foreground",
              )}
            >
              {hint.message}
            </p>
          ) : (
            <p
              title={summary}
              className="truncate text-xs text-muted-foreground"
            >
              {summary}
            </p>
          )}
          {variableName && (
            <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
              {variableName}
            </p>
          )}
        </div>
      </div>
    );
  },
);

WorkflowNode.displayName = "WorkflowNode";
