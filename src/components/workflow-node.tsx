"use client";

import {
  type NodeProps,
  NodeToolbar,
  Position,
  useNodeConnections,
} from "@xyflow/react";
import {
  CopyIcon,
  FlaskConicalIcon,
  type LucideIcon,
  PlayIcon,
  PlusIcon,
  SettingsIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import { memo, type ReactNode, useEffect, useRef, useState } from "react";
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
import { StepLabel } from "@/features/editor/components/step-label";
import {
  type NodeHint,
  useEditor,
  useNodeHint,
} from "@/features/editor/context";
import { SOURCE_HANDLE, TARGET_HANDLE } from "@/features/editor/lib/graph";
import {
  getLiveState,
  getNodeDefinition,
  getNodeSummary,
  isTriggerType,
} from "@/features/editor/lib/node-catalog";
import { getTriggerSetup } from "@/features/editor/lib/setup-guide";
import { getStepLabel } from "@/features/editor/lib/step-name";
import { useNodeStatus } from "@/features/executions/hooks/use-node-status";
import {
  BRANCH_LABELS,
  BRANCHES,
  type Branch,
  getBranch,
  hasBranches,
} from "@/features/executions/lib/branches";
import { withoutStepPrefix } from "@/features/executions/lib/step-summary";
import { UpgradeButton } from "@/features/subscriptions/components/upgrade-button";
import { useIsSchedulePaused } from "@/features/triggers/hooks/use-paused-schedules";
import { isTimedTrigger } from "@/features/triggers/lib/timed-triggers";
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

const BRANCH_TOP: Record<Branch, number> = { yes: 12, no: 48 };

const BRANCH_TOUCH_SPACING: Record<Branch, string> = {
  yes: "pointer-coarse:-mt-2.5",
  no: "pointer-coarse:mt-2.5",
};

const AddStepButton = ({
  label,
  branch,
  children,
  onClick,
}: {
  label: string;
  branch?: Branch;
  children?: ReactNode;
  onClick: () => void;
}) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    style={{ top: branch && BRANCH_TOP[branch] }}
    className={cn(
      "nodrag nopan absolute left-full ml-5 flex h-6 min-w-6 -translate-y-1/2 items-center justify-center gap-1 rounded-md border border-dashed border-gray-400 bg-card text-gray-500 outline-none transition-colors duration-150 before:absolute before:-inset-2 before:content-[''] hover:border-primary hover:text-primary focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
      branch
        ? [
            "pr-1.5 pl-2 text-xs font-medium before:-inset-x-2 before:-inset-y-1.5 pointer-coarse:h-7 pointer-coarse:before:-inset-y-3.5",
            BRANCH_TOUCH_SPACING[branch],
          ]
        : "top-1/2",
    )}
  >
    {children}
    <PlusIcon aria-hidden className="size-3.5" />
  </button>
);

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
      runWithTestData,
      duplicateNode,
      remove,
    } = useEditor();
    const { isHovered, hoverProps } = useHover();
    const graphHint = useNodeHint(id);
    const run = useNodeStatus(stream, id);
    const nextSteps = useNodeConnections({ id, handleType: "source" });
    const isOverLimit = useIsSchedulePaused(id, isTimedTrigger(type));

    const definition = getNodeDefinition(type);
    if (!definition) return null;

    const isTrigger = isTriggerType(type);
    const triggerSetup = getTriggerSetup(type, data);
    const hint: NodeHint | undefined = triggerSetup
      ? { tone: "warning", message: triggerSetup }
      : graphHint;
    const hasSettings = type !== NodeType.MANUAL_TRIGGER;
    const branches = hasBranches(type) ? BRANCHES : [];
    const freeBranches = branches.filter(
      (branch) =>
        !nextSteps.some(
          (step) => getBranch(type, step.sourceHandle) === branch,
        ),
    );
    const badgeSide = branches.length > 0 ? "-left-2" : "-right-2";
    const isSkipped = run?.status === "skipped";
    const pointerProps = {
      ...hoverProps,
      onDoubleClick: hasSettings ? () => openSettings(id) : undefined,
    };
    const variableName =
      typeof data.variableName === "string" ? data.variableName : "";
    const summary = getNodeSummary(type, data);
    const live = getLiveState(type, data);
    const isPaused = isOverLimit && live?.isOn === true;
    const detail =
      run?.status === "error"
        ? withoutStepPrefix(run.error ?? "This step failed")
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
          {isTrigger && hasSettings && (
            <ToolbarButton
              label="Run with test data"
              icon={FlaskConicalIcon}
              className="text-green-600"
              onClick={() => runWithTestData(id)}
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
          badgeClassName={badgeSide}
        >
          <BaseNode className={isTrigger ? "rounded-l-[20px]" : undefined}>
            <NodeIcon icon={definition.icon} size={24} />
            {hint?.tone === "warning" && !run && (
              <span
                className={cn(
                  "absolute -top-2 flex size-4.5 items-center justify-center rounded-full border-2 border-background bg-amber-500 text-white",
                  badgeSide,
                )}
              >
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
        {branches.length === 0 && (
          <BaseHandle
            id={SOURCE_HANDLE}
            type="source"
            position={Position.Right}
          />
        )}
        {branches.map((branch) => (
          <BaseHandle
            key={branch}
            id={branch}
            type="source"
            position={Position.Right}
            style={{ top: BRANCH_TOP[branch] }}
            title={BRANCH_LABELS[branch]}
            aria-label={`${BRANCH_LABELS[branch]} output`}
            className="before:-inset-y-3!"
          />
        ))}
        {!dragging &&
          freeBranches.map((branch) => (
            <AddStepButton
              key={branch}
              label={`Add a step for ${BRANCH_LABELS[branch]}`}
              branch={branch}
              onClick={() => openPicker({ sourceId: id, branch })}
            >
              {BRANCH_LABELS[branch]}
            </AddStepButton>
          ))}
        {branches.length === 0 && nextSteps.length === 0 && !dragging && (
          <AddStepButton
            label={`Add a step after ${getStepLabel({ type, data })}`}
            onClick={() => openPicker({ sourceId: id })}
          />
        )}

        <div className="absolute top-full left-1/2 mt-2 w-40 -translate-x-1/2 text-center leading-tight">
          <StepLabel
            id={id}
            type={type}
            data={data}
            onOpen={hasSettings ? () => openSettings(id) : undefined}
          />
          {detail ? (
            <p title={detail} className="line-clamp-2 text-xs text-red-700">
              {detail}
            </p>
          ) : isSkipped ? (
            <p
              title="A condition sent this run another way"
              className="text-xs text-muted-foreground"
            >
              Skipped this time
            </p>
          ) : run?.branch ? (
            <p title={summary} className="text-xs font-medium text-green-700">
              Answer: {BRANCH_LABELS[run.branch]}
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
          ) : isPaused ? (
            <>
              <p className="text-xs text-amber-700">
                <span className="font-medium">Paused</span>, over the free plan
                limit
              </p>
              <UpgradeButton className="nodrag nopan mt-1.5 h-7 px-2.5 text-xs" />
            </>
          ) : (
            <p
              title={summary}
              className={cn(
                "text-xs text-muted-foreground",
                live ? "line-clamp-2" : "truncate",
              )}
            >
              {live && (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      "mr-1 inline-block size-2 rounded-full",
                      live.isOn ? "bg-green-600" : "bg-gray-400",
                    )}
                  />
                  {live.label && (
                    <span
                      className={cn(
                        "font-medium",
                        live.isOn ? "text-green-700" : "text-foreground",
                      )}
                    >
                      {live.label}
                      <span aria-hidden> · </span>
                    </span>
                  )}
                </>
              )}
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
