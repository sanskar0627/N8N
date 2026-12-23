"use client";

import { Loader2Icon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdateWorkflowName } from "../hooks/use-workflows";
import { MAX_WORKFLOW_NAME_LENGTH } from "../lib/workflow-name";

export const RenameDialog = ({
  workflow,
  onClose,
}: {
  workflow: { id: string; name: string };
  onClose: () => void;
}) => {
  const id = useId();
  const rename = useUpdateWorkflowName();
  const [name, setName] = useState(workflow.name);
  const trimmed = name.trim();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!trimmed || rename.isPending) return;
    if (trimmed === workflow.name) {
      onClose();
      return;
    }
    rename.mutate({ id: workflow.id, name: trimmed }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="motion-reduce:animate-none! sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader className="text-left">
            <DialogTitle>Rename workflow</DialogTitle>
            <DialogDescription className="sr-only">
              Give this workflow a new name.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor={id}>Name</Label>
            <Input
              id={id}
              value={name}
              maxLength={MAX_WORKFLOW_NAME_LENGTH}
              autoComplete="off"
              onFocus={(event) => event.target.select()}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!trimmed || rename.isPending}>
              {rename.isPending && (
                <Loader2Icon aria-hidden className="animate-spin" />
              )}
              Rename
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
