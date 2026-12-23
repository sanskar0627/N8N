"use client";

import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleXIcon,
  Loader2Icon,
  MoreVerticalIcon,
  PencilIcon,
  PlugZapIcon,
  TrashIcon,
} from "lucide-react";
import { type RefObject, useRef, useState } from "react";
import { RelativeTime } from "@/components/relative-time";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { CheckState } from "../hooks/use-connection-checks";
import type { ConnectionCheck, SavedCredential } from "../types";
import { DeleteCredentialDialog } from "./delete-credential-dialog";
import { EditCredentialDialog } from "./edit-credential-dialog";

const CHECK_STYLES: Record<
  ConnectionCheck["status"],
  { icon: typeof CircleCheckIcon; className: string }
> = {
  valid: { icon: CircleCheckIcon, className: "text-emerald-700" },
  rejected: { icon: CircleXIcon, className: "text-destructive" },
  unknown: { icon: CircleAlertIcon, className: "text-muted-foreground" },
};

const CheckResult = ({ check }: { check?: CheckState }) => {
  if (!check) return null;
  if (check.status === "checking") {
    return (
      <p className="flex gap-1.5 text-xs text-muted-foreground">
        <Loader2Icon aria-hidden className="mt-0.5 size-3 animate-spin" />
        Testing...
      </p>
    );
  }
  const { icon: Icon, className } = CHECK_STYLES[check.status];
  return (
    <p className={cn("flex gap-1.5 text-xs", className)}>
      <Icon aria-hidden className="mt-0.5 size-3 shrink-0" />
      {check.message}
    </p>
  );
};

const describeUsage = (workflowCount: number) => {
  if (workflowCount === 0) return "Not used yet";
  return `Used by ${workflowCount} ${workflowCount === 1 ? "workflow" : "workflows"}`;
};

interface CredentialRowProps {
  credential: SavedCredential;
  check?: CheckState;
  onTest: () => void;
  connectButton: RefObject<HTMLButtonElement | null>;
}

export const CredentialRow = ({
  credential,
  check,
  onTest,
  connectButton,
}: CredentialRowProps) => {
  const [openDialog, setOpenDialog] = useState<"edit" | "delete" | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const nameButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [isDeleted, setIsDeleted] = useState(false);

  const openFrom = (dialog: "edit" | "delete", element: HTMLElement | null) => {
    opener.current = element;
    setOpenDialog(dialog);
  };

  const returnFocus = (event: Event) => {
    event.preventDefault();
    const target = isDeleted ? connectButton.current : opener.current;
    target?.focus();
  };

  return (
    <li
      className={cn(
        "border-t px-4 py-2.5",
        isDeleted && "pointer-events-none opacity-50",
      )}
    >
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <button
            ref={nameButton}
            type="button"
            title={credential.name}
            aria-label={`Edit ${credential.name}`}
            onClick={() => openFrom("edit", nameButton.current)}
            className="block max-w-full truncate rounded-sm text-left text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {credential.name}
          </button>
          <p className="text-xs text-muted-foreground">
            {describeUsage(credential.workflowCount)} · Updated{" "}
            <RelativeTime value={credential.updatedAt} />
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Test ${credential.name}`}
          disabled={check?.status === "checking"}
          onClick={onTest}
          className="px-2 text-xs text-muted-foreground pointer-coarse:h-10"
        >
          Test
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              ref={menuButton}
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${credential.name}`}
              className="-mr-2 size-8 text-muted-foreground pointer-coarse:size-10"
            >
              <MoreVerticalIcon className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(event) => {
              if (openDialog) event.preventDefault();
            }}
          >
            <DropdownMenuItem
              onSelect={() => openFrom("edit", menuButton.current)}
            >
              <PencilIcon className="size-4" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onTest}>
              <PlugZapIcon className="size-4" />
              Test connection
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => openFrom("delete", menuButton.current)}
            >
              <TrashIcon className="size-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div aria-live="polite" className={cn(check && "mt-1")}>
        <CheckResult check={check} />
      </div>
      <EditCredentialDialog
        open={openDialog === "edit"}
        onOpenChange={(open) => !open && setOpenDialog(null)}
        credential={credential}
        onSaved={onTest}
        onCloseAutoFocus={returnFocus}
      />
      <DeleteCredentialDialog
        open={openDialog === "delete"}
        onOpenChange={(open) => !open && setOpenDialog(null)}
        credential={credential}
        onDeleted={() => setIsDeleted(true)}
        onCloseAutoFocus={returnFocus}
      />
    </li>
  );
};
