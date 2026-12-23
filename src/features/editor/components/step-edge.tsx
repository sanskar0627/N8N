"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  getBezierPath,
} from "@xyflow/react";
import { XIcon } from "lucide-react";
import { memo, useState } from "react";
import { useEditor } from "@/features/editor/context";
import { useNodeStatus } from "@/features/executions/hooks/use-node-status";
import { BRANCH_LABELS, isBranch } from "@/features/executions/lib/branches";
import { cn } from "@/lib/utils";

export const StepEdge = memo(
  ({
    id,
    source,
    sourceHandleId,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    selected,
    markerEnd,
  }: EdgeProps) => {
    const { remove, stream } = useEditor();
    const sourceRun = useNodeStatus(stream, source);
    const branch = isBranch(sourceHandleId) ? sourceHandleId : null;
    const isNotTaken =
      sourceRun?.status === "skipped" ||
      Boolean(branch && sourceRun?.branch && sourceRun.branch !== branch);
    const [isHovered, setIsHovered] = useState(false);
    const [path, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition,
      targetPosition,
    });
    const hoverProps = {
      onMouseEnter: () => setIsHovered(true),
      onMouseLeave: () => setIsHovered(false),
    };
    const isActive = isHovered || selected;

    return (
      <g {...hoverProps}>
        <BaseEdge
          id={id}
          path={path}
          markerEnd={markerEnd}
          interactionWidth={28}
          className={cn(
            "stroke-[1.5]! transition-[stroke] duration-150",
            isActive ? "stroke-primary!" : "stroke-slate-400!",
            isNotTaken && !isActive && "opacity-40 [stroke-dasharray:4_4]!",
          )}
        />
        <EdgeLabelRenderer>
          {branch && (
            <span
              style={{
                transform: `translate(-50%, -50%) translate(${sourceX + 30}px, ${sourceY}px)`,
              }}
              className={cn(
                "pointer-events-none absolute rounded-full border bg-background px-1.5 text-[11px] leading-4 font-medium",
                isNotTaken
                  ? "text-muted-foreground opacity-60"
                  : sourceRun?.branch === branch
                    ? "border-green-600 text-green-700"
                    : "text-foreground",
              )}
            >
              {BRANCH_LABELS[branch]}
            </span>
          )}
          <button
            type="button"
            tabIndex={isActive ? 0 : -1}
            aria-label="Remove connection"
            onClick={() => remove({ edgeIds: [id] })}
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
            className={cn(
              "nodrag nopan absolute flex size-5 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm outline-none transition-opacity duration-150 before:absolute before:-inset-2 before:content-[''] hover:border-red-600 hover:text-red-600 focus-visible:ring-3 focus-visible:ring-ring/50",
              isActive
                ? "pointer-events-auto"
                : "pointer-events-none opacity-0",
            )}
          >
            <XIcon aria-hidden className="size-3" />
          </button>
        </EdgeLabelRenderer>
      </g>
    );
  },
);

StepEdge.displayName = "StepEdge";
