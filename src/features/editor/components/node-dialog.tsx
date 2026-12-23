"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { NodeIcon } from "./node-icon";
import { StepNameField, useStepNameField } from "./step-name-field";

const DOUBLE_CLICK_MS = 500;

const focusFirstField = (event: Event) => {
  const dialog = event.currentTarget;
  if (!(dialog instanceof HTMLElement)) return;
  event.preventDefault();
  const field = dialog.querySelector<HTMLElement>(
    "form :is(input, textarea, button):not([disabled], [tabindex='-1'])",
  );
  (field ?? dialog).focus();
};

interface NodeDialogProps {
  icon: string;
  title: string;
  description: string;
  isDirty?: boolean;
  onClose: () => void;
  children: (requestClose: () => void) => ReactNode;
}

export const NodeDialog = ({
  icon,
  title,
  description,
  isDirty = false,
  onClose,
  children,
}: NodeDialogProps) => {
  const [isConfirming, setIsConfirming] = useState(false);
  const [openedAt] = useState(() => performance.now());
  const stepName = useStepNameField();
  const discard = () => {
    stepName?.discard();
    onClose();
  };
  const requestClose = () => {
    if (isDirty) setIsConfirming(true);
    else onClose();
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && requestClose()}>
        <DialogContent
          onOpenAutoFocus={focusFirstField}
          onPointerDownOutside={(event) => {
            if (performance.now() - openedAt < DOUBLE_CLICK_MS) {
              event.preventDefault();
            }
          }}
          className="flex max-h-[90dvh] flex-col gap-0 p-0 motion-reduce:animate-none! sm:max-w-2xl"
        >
          <DialogHeader className="border-b px-5 py-4 pr-12 text-left sm:px-6">
            <DialogTitle className="flex items-center gap-2.5">
              <NodeIcon icon={icon} />
              {title}
            </DialogTitle>
            <DialogDescription>{description}</DialogDescription>
            <StepNameField />
          </DialogHeader>
          {children(requestClose)}
        </DialogContent>
      </Dialog>
      <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your edits?</AlertDialogTitle>
            <AlertDialogDescription>
              The changes you made to this step will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={discard}>
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export const NodeDialogBody = ({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) => (
  <div
    className={cn(
      "min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6",
      className,
    )}
  >
    {children}
  </div>
);

export const NodeDialogFooter = ({
  note,
  error,
  children,
}: {
  note?: string;
  error?: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-3 border-t px-5 py-3 sm:flex-row sm:items-center sm:px-6">
    {error ? (
      <p role="alert" className="flex-1 text-sm text-destructive">
        {error}
      </p>
    ) : (
      <p className="flex-1 text-xs text-muted-foreground">{note}</p>
    )}
    <div className="flex justify-end gap-2">{children}</div>
  </div>
);
