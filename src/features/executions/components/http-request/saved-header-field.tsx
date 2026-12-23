"use client";

import { useMutation } from "@tanstack/react-query";
import {
  KeyRoundIcon,
  Loader2Icon,
  LockIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { type KeyboardEvent, useId, useState } from "react";
import { toast } from "sonner";
import { SecretInput } from "@/components/secret-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEditor } from "@/features/editor/context";
import { STORED_SECRET_FLAG } from "@/features/workflows/lib/stored-secret";
import { useTRPC } from "@/trpc/client";
import {
  DEFAULT_SAVED_HEADER,
  SAVED_HEADER_NAME,
  type SavedHeaderInput,
  type SavedHeaderKind,
  savedHeaderInputSchema,
} from "./saved-header";

const EMPTY: SavedHeaderInput = { kind: "bearer", name: "", value: "" };

type Problems = Partial<Record<"name" | "value" | "save", string>>;

interface SavedHeaderFieldProps {
  nodeId: string;
  initialName: string;
  isInitiallySaved: boolean;
  unsavedMessage?: string;
  onDraftChange: (hasDraft: boolean) => void;
}

export const SavedHeaderField = ({
  nodeId,
  initialName,
  isInitiallySaved,
  unsavedMessage,
  onDraftChange,
}: SavedHeaderFieldProps) => {
  const id = useId();
  const trpc = useTRPC();
  const { workflowId, isNodeSaved, save, patchSavedNode } = useEditor();
  const [name, setName] = useState(initialName);
  const [isSaved, setIsSaved] = useState(isInitiallySaved);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<SavedHeaderInput>(EMPTY);
  const [problems, setProblems] = useState<Problems>({});
  const [isWorking, setIsWorking] = useState(false);
  const saveHeader = useMutation(
    trpc.workflows.saveRequestHeader.mutationOptions(),
  );
  const removeHeader = useMutation(
    trpc.workflows.removeRequestHeader.mutationOptions(),
  );

  const edit = (changes: Partial<SavedHeaderInput>) => {
    const next = { ...draft, ...changes };
    setDraft(next);
    setProblems({});
    onDraftChange(next.value.trim() !== "");
  };

  const open = () => {
    const isCustom = name !== "" && name !== DEFAULT_SAVED_HEADER;
    setDraft(isCustom ? { kind: "header", name, value: "" } : EMPTY);
    setProblems({});
    setIsEditing(true);
  };

  const close = () => {
    setDraft(EMPTY);
    setProblems({});
    setIsEditing(false);
    onDraftChange(false);
  };

  const run = async (work: () => Promise<unknown>) => {
    setIsWorking(true);
    setProblems({});
    try {
      await work();
    } catch (error) {
      setProblems({
        save: error instanceof Error ? error.message : "Something went wrong",
      });
    }
    setIsWorking(false);
  };

  const submit = () => {
    if (isWorking) return;
    const checked = savedHeaderInputSchema.safeParse(draft);
    if (!checked.success) {
      setProblems(
        Object.fromEntries(
          checked.error.issues.map(({ path, message }) => [path[0], message]),
        ),
      );
      return;
    }
    run(async () => {
      if (!isNodeSaved(nodeId)) {
        const result = await save();
        if (!result.ok) throw new Error(result.error);
      }
      const saved = await saveHeader.mutateAsync({
        workflowId,
        nodeId,
        header: draft,
      });
      patchSavedNode(nodeId, {
        [SAVED_HEADER_NAME]: saved.name,
        [STORED_SECRET_FLAG]: true,
      });
      setName(saved.name);
      setIsSaved(true);
      close();
      toast.success("Key saved");
    });
  };

  const remove = () =>
    run(async () => {
      if (isNodeSaved(nodeId)) {
        await removeHeader.mutateAsync({ workflowId, nodeId });
      }
      patchSavedNode(nodeId, {
        [SAVED_HEADER_NAME]: undefined,
        [STORED_SECRET_FLAG]: undefined,
      });
      setName("");
      setIsSaved(false);
      close();
    });

  const submitOnEnter = (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    submit();
  };

  const isMissing = name !== "" && !isSaved;
  const valueProblem = problems.value ?? unsavedMessage;

  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 text-sm font-medium">API key or token</legend>

      {name === "" && !isEditing && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 text-sm text-muted-foreground">
            Optional. Stored encrypted and never shown again.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={open}>
            <KeyRoundIcon aria-hidden />
            Add key
          </Button>
        </div>
      )}

      {name !== "" && !isEditing && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
          <div className="flex min-w-0 items-start gap-2.5 text-sm">
            {isMissing ? (
              <TriangleAlertIcon
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-amber-600"
              />
            ) : (
              <LockIcon
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              />
            )}
            <div className="min-w-0">
              <p className="font-mono break-all">{name}</p>
              <p className="text-muted-foreground">
                {isMissing
                  ? "Copies and files don't include the key. Add it again."
                  : "Saved, not shown again"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isWorking}
              onClick={open}
            >
              {isMissing ? "Add key" : "Replace"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isWorking}
              onClick={remove}
              className="text-muted-foreground hover:text-destructive"
            >
              {isWorking && (
                <Loader2Icon aria-hidden className="animate-spin" />
              )}
              Remove
            </Button>
          </div>
        </div>
      )}

      {isEditing && (
        <div className="space-y-4 rounded-md border p-3 sm:p-4">
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
            <div className="space-y-2">
              <Label htmlFor={`${id}-kind`}>Send it as</Label>
              <Select
                value={draft.kind}
                onValueChange={(kind) =>
                  edit({ kind: kind as SavedHeaderKind })
                }
              >
                <SelectTrigger id={`${id}-kind`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bearer">Bearer token</SelectItem>
                  <SelectItem value="header">Custom header</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {draft.kind === "header" && (
              <div className="space-y-2">
                <Label htmlFor={`${id}-name`}>Header name</Label>
                <Input
                  id={`${id}-name`}
                  value={draft.name}
                  onChange={(event) => edit({ name: event.target.value })}
                  onKeyDown={submitOnEnter}
                  placeholder="X-API-Key"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={Boolean(problems.name)}
                  aria-describedby={`${id}-name-problem`}
                  className="font-mono text-sm"
                />
                <p
                  id={`${id}-name-problem`}
                  className="text-sm text-destructive empty:hidden"
                >
                  {problems.name}
                </p>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-value`}>
              {draft.kind === "bearer" ? "Token" : "Value"}
            </Label>
            <SecretInput
              id={`${id}-value`}
              label="key"
              autoFocus
              autoComplete="off"
              data-1p-ignore
              value={draft.value}
              onChange={(event) => edit({ value: event.target.value })}
              onKeyDown={submitOnEnter}
              placeholder="Paste it here"
              aria-invalid={Boolean(valueProblem)}
              aria-describedby={`${id}-value-help`}
            />
            <p
              id={`${id}-value-help`}
              className={
                valueProblem
                  ? "text-sm text-destructive"
                  : "text-sm text-muted-foreground"
              }
            >
              {valueProblem ??
                (draft.kind === "bearer"
                  ? "Sent as Authorization: Bearer, which most APIs expect."
                  : "Sent exactly as you paste it.")}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isWorking}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isWorking}
              onClick={submit}
            >
              {isWorking && (
                <Loader2Icon aria-hidden className="animate-spin" />
              )}
              Save key
            </Button>
          </div>
        </div>
      )}
      {problems.save && (
        <p role="alert" className="text-sm text-destructive">
          {problems.save}
        </p>
      )}
    </fieldset>
  );
};
