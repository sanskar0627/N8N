"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CREDENTIAL_CONFIG } from "../config";
import type { PublicCredential } from "../types";
import { CredentialForm } from "./credential-form";

interface EditCredentialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  credential: PublicCredential;
  onSaved: (credential: PublicCredential) => void;
  onCloseAutoFocus: (event: Event) => void;
}

export const EditCredentialDialog = ({
  open,
  onOpenChange,
  credential,
  onSaved,
  onCloseAutoFocus,
}: EditCredentialDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent
      className="max-h-[90dvh] overflow-y-auto motion-reduce:animate-none! sm:max-w-lg"
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <DialogHeader className="text-left">
        <DialogTitle>
          Edit {CREDENTIAL_CONFIG[credential.type].label} credential
        </DialogTitle>
        <DialogDescription>
          Changes apply to every workflow that uses it.
        </DialogDescription>
      </DialogHeader>
      <CredentialForm
        compact
        initialData={credential}
        defaultType={credential.type}
        onCancel={() => onOpenChange(false)}
        onSuccess={(saved) => {
          onOpenChange(false);
          onSaved(saved);
        }}
      />
    </DialogContent>
  </Dialog>
);
