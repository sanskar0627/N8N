"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CREDENTIAL_CONFIG } from "@/features/credentials/config";
import type { PublicCredential } from "@/features/credentials/types";
import type { CredentialType } from "@/generated/prisma/enums";
import { useCredentialsByType } from "../hooks/use-credentials";
import { CredentialForm } from "./credential-form";

interface AddCredentialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: CredentialType;
  onCreated: (credential: PublicCredential) => void;
}

export const AddCredentialDialog = ({
  open,
  onOpenChange,
  type,
  onCreated,
}: AddCredentialDialogProps) => {
  const [created, setCreated] = useState<PublicCredential | null>(null);
  const { data: options } = useCredentialsByType(type, open);
  const isSelectable =
    created !== null &&
    (!options || options.some((option) => option.id === created.id));

  useEffect(() => {
    if (!created || !isSelectable) return;
    const selectOnceListed = setTimeout(() => {
      setCreated(null);
      onCreated(created);
      onOpenChange(false);
    });
    return () => clearTimeout(selectOnceListed);
  }, [created, isSelectable, onCreated, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle>
            Add {CREDENTIAL_CONFIG[type].label} credential
          </DialogTitle>
          <DialogDescription>
            Save it once and reuse it in any workflow.
          </DialogDescription>
        </DialogHeader>
        <CredentialForm
          compact
          defaultType={type}
          onCancel={() => onOpenChange(false)}
          onSuccess={setCreated}
        />
      </DialogContent>
    </Dialog>
  );
};
