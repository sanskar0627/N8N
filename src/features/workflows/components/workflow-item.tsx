"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CopyIcon, HistoryIcon, PencilIcon, WorkflowIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EntityItem } from "@/components/entity-components";
import { RelativeTime } from "@/components/relative-time";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { NodeIcon } from "@/features/editor/components/node-icon";
import {
  getNodeDefinition,
  isTriggerType,
} from "@/features/editor/lib/node-definitions";
import { ExecutionStatusIcon } from "@/features/executions/components/execution-status";
import type { ExecutionStatus } from "@/generated/prisma/enums";
import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import { useTRPC } from "@/trpc/client";
import {
  useDuplicateWorkflow,
  useRemoveWorkflow,
} from "../hooks/use-workflows";
import { RenameDialog } from "./rename-dialog";

const MAX_ICONS = 4;

const LAST_RUN_TEXT: Record<ExecutionStatus, string> = {
  RUNNING: "Running, started",
  SUCCESS: "Succeeded",
  FAILED: "Failed",
};

export type WorkflowListItem = {
  id: string;
  name: string;
  updatedAt: Date;
  stepTypes: string[];
  lastRun: { id: string; status: ExecutionStatus; startedAt: Date } | null;
};

const LastRun = ({ run }: { run: WorkflowListItem["lastRun"] }) =>
  run ? (
    <>
      <ExecutionStatusIcon
        status={run.status}
        className="mr-1 inline size-3.5 align-[-0.2em]"
      />
      {LAST_RUN_TEXT[run.status]} <RelativeTime value={run.startedAt} />
    </>
  ) : (
    "Never run"
  );

const StepIcons = ({ types }: { types: string[] }) => {
  const steps = types.flatMap((type) => getNodeDefinition(type) ?? []);
  const shown = steps.slice(0, MAX_ICONS);
  if (shown.length === 0) return null;

  return (
    <span
      role="img"
      aria-label={`Steps: ${steps.map(({ label }) => label).join(", ")}`}
      className="mr-1 hidden items-center gap-1 sm:flex"
    >
      {shown.map(({ icon, label }, index) => (
        <span
          key={`${label}-${index.toString()}`}
          title={label}
          className="flex size-7 items-center justify-center rounded-md border bg-card"
        >
          <NodeIcon icon={icon} size={15} />
        </span>
      ))}
      {steps.length > shown.length && (
        <span className="px-1 text-xs text-muted-foreground">
          +{steps.length - shown.length}
        </span>
      )}
    </span>
  );
};

export const WorkflowItem = ({ data }: { data: WorkflowListItem }) => {
  const removeWorkflow = useRemoveWorkflow();
  const duplicateWorkflow = useDuplicateWorkflow();
  const { handleError, modal } = useUpgradeModal();
  const queryClient = useQueryClient();
  const router = useRouter();
  const trpc = useTRPC();
  const [isRenaming, setIsRenaming] = useState(false);
  const triggers = data.stepTypes.flatMap((type) =>
    isTriggerType(type) ? (getNodeDefinition(type) ?? []) : [],
  );

  const duplicate = () => {
    if (duplicateWorkflow.isPending) return;
    duplicateWorkflow.mutate(
      { id: data.id },
      {
        onSuccess: (copy) =>
          toast.success(`Created "${copy.name}"`, {
            description:
              "Webhook secrets and keys typed into steps are not copied.",
            action: {
              label: "Open",
              onClick: () => router.push(`/workflows/${copy.id}`),
            },
          }),
        onError: handleError,
      },
    );
  };

  return (
    <>
      {modal}
      <EntityItem
        href={`/workflows/${data.id}`}
        title={data.name}
        subtitle={
          <>
            <LastRun run={data.lastRun} />
            <span className="max-sm:hidden">
              {" · Changed "}
              <RelativeTime value={data.updatedAt} />
            </span>
            {triggers.length > 0 && (
              <>
                {" · "}
                <span title={triggers[0].description}>
                  {triggers.map(({ label }) => label).join(", ")}
                </span>
              </>
            )}
          </>
        }
        image={
          triggers[0] ? (
            <NodeIcon icon={triggers[0].icon} size={18} />
          ) : (
            <WorkflowIcon className="size-4" />
          )
        }
        actions={
          <StepIcons
            types={data.stepTypes.filter((type) => !isTriggerType(type))}
          />
        }
        menuItems={
          <>
            <DropdownMenuItem onSelect={() => setIsRenaming(true)}>
              <PencilIcon className="size-4" />
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={duplicate}
              disabled={duplicateWorkflow.isPending}
            >
              <CopyIcon className="size-4" />
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={`/executions?workflowId=${data.id}`}>
                <HistoryIcon className="size-4" />
                See runs
              </Link>
            </DropdownMenuItem>
          </>
        }
        onRemove={() =>
          removeWorkflow.mutateAsync(
            { id: data.id },
            {
              onError: (error) => {
                if (error.data?.code === "NOT_FOUND") {
                  queryClient.invalidateQueries(
                    trpc.workflows.getMany.pathFilter(),
                  );
                }
              },
            },
          )
        }
        removeDescription="Its past runs are deleted too, and anything that triggers it from outside stops working. This can't be undone."
        isRemoving={removeWorkflow.isPending || removeWorkflow.isSuccess}
      />
      {isRenaming && (
        <RenameDialog workflow={data} onClose={() => setIsRenaming(false)} />
      )}
    </>
  );
};
