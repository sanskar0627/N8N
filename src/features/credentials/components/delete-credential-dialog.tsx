"use client";

import { Loader2Icon } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useRemoveCredential } from "../hooks/use-credentials";
import type { PublicCredential } from "../types";

interface DeleteCredentialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  credential: PublicCredential;
  onDeleted: () => void;
  onCloseAutoFocus: (event: Event) => void;
}

export const DeleteCredentialDialog = ({
  open,
  onOpenChange,
  credential,
  onDeleted,
  onCloseAutoFocus,
}: DeleteCredentialDialogProps) => {
  const removeCredential = useRemoveCredential();
  const isRemoving = removeCredential.isPending;

  const handleDelete = () => {
    if (isRemoving) return;
    removeCredential.mutate(
      { id: credential.id },
      { onSuccess: onDeleted, onSettled: () => onOpenChange(false) },
    );
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => !isRemoving && onOpenChange(next)}
    >
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle className="max-w-full break-words">
            Delete "{credential.name}"?
          </AlertDialogTitle>
          <AlertDialogDescription>
            You'll need the key again if you want to add it back. This can't be
            undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isRemoving}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={isRemoving}
            onClick={handleDelete}
          >
            {isRemoving && <Loader2Icon className="size-4 animate-spin" />}
            {isRemoving ? "Deleting..." : "Delete"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
