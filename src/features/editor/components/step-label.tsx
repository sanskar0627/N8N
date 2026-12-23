"use client";

import { type MouseEvent, useEffect, useRef } from "react";
import { useEditor, useIsRenaming } from "@/features/editor/context";
import { getNodeLabel } from "@/features/editor/lib/node-catalog";
import {
  getStepLabel,
  getStepName,
  MAX_STEP_NAME,
} from "@/features/editor/lib/step-name";

const DOUBLE_CLICK_MS = 250;

interface StepLabelProps {
  id: string;
  type: string;
  data: Record<string, unknown>;
  onOpen?: () => void;
}

const focusCanvasStep = (id: string) =>
  document
    .querySelector<HTMLElement>(
      `.react-flow__node[data-id="${CSS.escape(id)}"]`,
    )
    ?.focus({ preventScroll: true });

const RenameInput = ({ id, type, data }: StepLabelProps) => {
  const { renameStep, startRename } = useEditor();
  const inputRef = useRef<HTMLInputElement>(null);
  const isDone = useRef(false);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.select();
  }, []);

  const finish = (value: string | null) => {
    if (isDone.current) return;
    isDone.current = true;
    if (value !== null) renameStep(id, value);
    startRename(null);
  };

  return (
    <input
      ref={inputRef}
      defaultValue={getStepName({ data })}
      placeholder={getNodeLabel(type)}
      maxLength={MAX_STEP_NAME}
      aria-label="Step name"
      autoComplete="off"
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={(event) => finish(event.target.value)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing) return;
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        finish(event.key === "Enter" ? event.currentTarget.value : null);
        focusCanvasStep(id);
      }}
      className="nodrag nopan h-6 w-full rounded-sm border border-ring bg-background px-1 text-center text-sm font-medium outline-none ring-3 ring-ring/50 pointer-coarse:text-base"
    />
  );
};

export const StepLabel = (props: StepLabelProps) => {
  const { id, type, data, onOpen } = props;
  const { startRename } = useEditor();
  const isRenaming = useIsRenaming(id);
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(openTimer.current), []);

  if (isRenaming) return <RenameInput {...props} />;

  const label = getStepLabel({ type, data });
  const clickProps = {
    onClick: (event: MouseEvent) => {
      if (event.shiftKey || event.metaKey || event.ctrlKey) return;
      clearTimeout(openTimer.current);
      if (event.detail < 2) {
        openTimer.current = setTimeout(() => onOpen?.(), DOUBLE_CLICK_MS);
      }
    },
    onDoubleClick: (event: MouseEvent) => {
      event.stopPropagation();
      clearTimeout(openTimer.current);
      startRename(id);
    },
  };
  return (
    <p
      {...clickProps}
      data-step-label
      title={`${label} (double-click to rename)`}
      className="line-clamp-2 text-sm font-medium break-words"
    >
      {label}
    </p>
  );
};
