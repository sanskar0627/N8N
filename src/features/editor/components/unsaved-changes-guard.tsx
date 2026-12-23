"use client";

import { Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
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
import { useEditor } from "@/features/editor/context";

export const UnsavedChangesGuard = ({ isDirty }: { isDirty: boolean }) => {
  const router = useRouter();
  const { save, discardChanges } = useEditor();
  const [destination, setDestination] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isDirty) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target && link.target !== "_self") return;
      const url = new URL(link.href, window.location.href);
      if (
        url.origin !== window.location.origin ||
        url.pathname === window.location.pathname
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setDestination(url.pathname + url.search + url.hash);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleClick, true);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleClick, true);
    };
  }, [isDirty]);

  const leave = () => {
    if (destination) router.push(destination);
    setDestination(null);
  };

  const saveAndLeave = async () => {
    setIsSaving(true);
    const result = await save();
    setIsSaving(false);
    if (result.ok) {
      leave();
      return;
    }
    setDestination(null);
    toast.error("Couldn't save this workflow", {
      description: result.error,
      action: result.action,
    });
  };

  return (
    <AlertDialog
      open={destination !== null}
      onOpenChange={(open) => {
        if (!open && !isSaving) setDestination(null);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Save your changes?</AlertDialogTitle>
          <AlertDialogDescription>
            This workflow has changes that haven&apos;t been saved.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSaving}>
            Keep editing
          </AlertDialogCancel>
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            onClick={() => {
              discardChanges();
              leave();
            }}
          >
            Leave without saving
          </Button>
          <Button type="button" disabled={isSaving} onClick={saveAndLeave}>
            {isSaving && (
              <Loader2Icon aria-hidden className="size-4 animate-spin" />
            )}
            Save and leave
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
