"use client";

import { useQuery } from "@tanstack/react-query";
import { type Edge, type Node, Panel } from "@xyflow/react";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ListTodoIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useEditor } from "@/features/editor/context";
import { getNodeDefinition } from "@/features/editor/lib/node-catalog";
import {
  canRunNow,
  getSetupTasks,
  type SetupTask,
} from "@/features/editor/lib/setup-guide";
import { useRunState } from "@/features/executions/hooks/use-node-status";
import { summarizeStepValue } from "@/features/executions/lib/step-summary";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTRPC } from "@/trpc/client";
import { NodeIcon } from "./node-icon";

const MAX_LINES = 4;
const UNFINISHED_RECHECK_MS = 300;

const GuideCard = ({
  icon,
  title,
  action,
  children,
}: {
  icon: ReactNode;
  title: string;
  action: ReactNode;
  children: ReactNode;
}) => (
  <section
    aria-label={title}
    className="w-72 max-w-[calc(100vw-2rem)] animate-in rounded-lg border bg-background shadow-sm duration-200 fade-in-0 motion-reduce:animate-none max-md:mt-12"
  >
    <div className="flex items-center gap-2 py-1.5 pr-1.5 pl-3">
      {icon}
      <h2 className="flex-1 text-sm font-medium">{title}</h2>
      {action}
    </div>
    <div className="border-t">{children}</div>
  </section>
);

const describeCount = (count: number) =>
  `${count} ${count === 1 ? "step" : "steps"} left to set up`;

const SetupGuide = ({
  tasks,
  onOpenStep,
}: {
  tasks: SetupTask[];
  onOpenStep: (nodeId: string) => void;
}) => {
  const isMobile = useIsMobile();
  const [choice, setChoice] = useState<boolean | null>(null);
  const isOpen = choice ?? !isMobile;
  const title = describeCount(tasks.length);

  if (!isOpen) {
    return (
      <Button
        type="button"
        variant="outline"
        aria-expanded={false}
        onClick={() => setChoice(true)}
        className="bg-background pointer-coarse:h-10"
      >
        <ListTodoIcon aria-hidden className="text-amber-600" />
        {title}
      </Button>
    );
  }

  return (
    <GuideCard
      icon={<ListTodoIcon aria-hidden className="size-4 text-amber-600" />}
      title={title}
      action={
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-expanded
          aria-label="Hide the list"
          onClick={() => setChoice(false)}
        >
          <ChevronDownIcon aria-hidden />
        </Button>
      }
    >
      <ul className="max-h-64 overflow-y-auto p-1">
        {tasks.map(({ nodeId, type, label, action }) => (
          <li key={nodeId}>
            <button
              type="button"
              onClick={() => onOpenStep(nodeId)}
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <NodeIcon
                icon={getNodeDefinition(type)?.icon ?? "globe"}
                size={18}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm">{action}</span>
                <span className="block text-xs text-muted-foreground">
                  {label}
                </span>
              </span>
              <ChevronRightIcon
                aria-hidden
                className="size-4 text-muted-foreground"
              />
            </button>
          </li>
        ))}
      </ul>
    </GuideCard>
  );
};

const FirstSuccess = ({
  executionId,
  onClose,
}: {
  executionId: string;
  onClose: () => void;
}) => {
  const trpc = useTRPC();
  const { data } = useQuery({
    ...trpc.executions.getOne.queryOptions({ id: executionId }),
    staleTime: 0,
    refetchInterval: ({ state }) =>
      state.data?.status === "RUNNING" ? UNFINISHED_RECHECK_MS : false,
  });
  const run = data?.status === "RUNNING" ? undefined : data;
  const output = (run?.output ?? {}) as Record<string, unknown>;
  const steps = (run?.steps ?? []).filter((step) => step.hasValue && step.name);

  return (
    <GuideCard
      icon={
        <CheckIcon aria-hidden className="size-4 stroke-3 text-emerald-600" />
      }
      title="Your workflow works"
      action={
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label="Close"
          onClick={onClose}
        >
          <XIcon aria-hidden />
        </Button>
      }
    >
      <ul aria-busy={!run} className="space-y-2 px-3 py-2.5">
        {!run && (
          <li className="space-y-1.5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-full" />
          </li>
        )}
        {steps.slice(-MAX_LINES).map((step) => (
          <li key={step.key} className="flex gap-2.5">
            <NodeIcon
              icon={getNodeDefinition(step.type)?.icon ?? "globe"}
              size={16}
              className="mt-0.5"
            />
            <span className="min-w-0 text-sm">
              {step.label}
              <span className="line-clamp-2 text-xs break-words text-muted-foreground">
                {summarizeStepValue(step.type, output[step.name ?? ""])}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <div className="px-3 pb-3">
        <Button size="sm" variant="outline" className="w-full" asChild>
          <Link href={`/executions/${executionId}`}>See the full result</Link>
        </Button>
      </div>
    </GuideCard>
  );
};

const useFirstSuccess = () => {
  const { workflowId, stream } = useEditor();
  const trpc = useTRPC();
  const run = useRunState(stream);
  const [hadSuccess, setHadSuccess] = useState<boolean | null>(null);
  const [firstRunId, setFirstRunId] = useState<string | null>(null);

  const { data } = useQuery({
    ...trpc.executions.getMany.queryOptions({
      workflowId,
      status: "SUCCESS",
      pageSize: 1,
    }),
    enabled: hadSuccess === null,
    staleTime: 0,
  });

  useEffect(() => {
    if (hadSuccess === null && data) setHadSuccess(data.totalCount > 0);
  }, [data, hadSuccess]);

  useEffect(() => {
    if (hadSuccess === false && run.status === "SUCCESS" && run.executionId) {
      setHadSuccess(true);
      setFirstRunId(run.executionId);
    }
  }, [hadSuccess, run.executionId, run.status]);

  return {
    isUntried: hadSuccess === false && run.status === null,
    firstRunId,
    dismiss: () => setFirstRunId(null),
  };
};

export const WorkflowGuide = ({
  nodes,
  edges,
  onOpenStep,
}: {
  nodes: Node[];
  edges: Edge[];
  onOpenStep: (nodeId: string) => void;
}) => {
  const { isUntried, firstRunId, dismiss } = useFirstSuccess();
  const tasks = getSetupTasks(nodes);

  if (firstRunId) {
    return (
      <Panel position="top-left">
        <FirstSuccess executionId={firstRunId} onClose={dismiss} />
      </Panel>
    );
  }
  if (tasks.length > 0) {
    return (
      <Panel position="top-left">
        <SetupGuide tasks={tasks} onOpenStep={onOpenStep} />
      </Panel>
    );
  }
  if (isUntried && canRunNow(nodes, edges)) {
    return (
      <Panel position="top-left" className="pointer-events-none">
        <p className="flex max-w-[calc(100vw-10rem)] items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm shadow-sm">
          <SparklesIcon
            aria-hidden
            className="size-4 shrink-0 text-emerald-600"
          />
          Ready to go. Run it below to see what it does.
        </p>
      </Panel>
    );
  }
  return null;
};
