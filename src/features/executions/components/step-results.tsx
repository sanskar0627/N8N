"use client";

import {
  CheckIcon,
  ChevronRightIcon,
  CircleDashedIcon,
  MinusIcon,
  XIcon,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { NodeIcon } from "@/features/editor/components/node-icon";
import { getNodeDefinition } from "@/features/editor/lib/node-definitions";
import { NodeType } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import {
  getMainValue,
  type StepResult,
  type StepResultStatus,
  summarizeStepValue,
  withoutStepPrefix,
} from "../lib/step-summary";
import { ReadableValue } from "./readable-value";

const STATUS: Record<
  StepResultStatus,
  { icon: typeof CheckIcon; label: string; className: string }
> = {
  done: {
    icon: CheckIcon,
    label: "Done",
    className: "bg-emerald-50 text-emerald-700",
  },
  failed: { icon: XIcon, label: "Failed", className: "bg-red-50 text-red-700" },
  skipped: {
    icon: MinusIcon,
    label: "Did not run",
    className: "bg-muted text-muted-foreground",
  },
  other_path: {
    icon: MinusIcon,
    label: "Skipped",
    className: "bg-muted text-muted-foreground",
  },
  unknown: {
    icon: CircleDashedIcon,
    label: "No data",
    className: "bg-muted text-muted-foreground",
  },
};

const getSummary = (
  step: StepResult,
  value: unknown,
  error: string | null,
): string => {
  if (step.status === "failed") {
    return withoutStepPrefix(step.error ?? error ?? "This step failed");
  }
  if (step.status === "other_path") {
    return "Skipped, because a condition sent this run another way";
  }
  if (step.status === "skipped") return "Did not run";
  if (step.type === NodeType.MANUAL_TRIGGER) return "Started by hand";
  return step.hasValue
    ? summarizeStepValue(step.type, value)
    : "No data from this step in this run";
};

const Row = ({
  step,
  summary,
  children,
}: {
  step: StepResult;
  summary: string;
  children?: React.ReactNode;
}) => {
  const status = STATUS[step.status];
  const definition = getNodeDefinition(step.type);

  return (
    <span className="flex w-full items-center gap-3 px-4 py-3">
      <span className="relative flex size-9 shrink-0 items-center justify-center rounded-md border bg-card">
        <NodeIcon icon={definition?.icon ?? "globe"} size={18} />
        <span
          className={cn(
            "absolute -right-1.5 -bottom-1.5 flex size-4 items-center justify-center rounded-full border-2 border-background",
            status.className,
          )}
        >
          <status.icon aria-hidden className="size-2.5 stroke-3" />
          <span className="sr-only">{status.label}</span>
        </span>
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-sm font-medium">{step.label}</span>
          {step.name && (
            <code className="truncate text-xs text-muted-foreground">
              {step.name}
            </code>
          )}
        </span>
        <span
          className={cn(
            "block text-xs text-muted-foreground",
            step.hasValue ? "truncate" : "break-words",
            step.status === "failed" && "text-red-700",
          )}
        >
          {summary}
        </span>
      </span>
      {children}
    </span>
  );
};

export const StepResults = ({
  steps,
  output,
  error,
}: {
  steps: StepResult[];
  output: Record<string, unknown>;
  error: string | null;
}) => {
  const lastWithValue = steps.findLast(
    (step) => step.hasValue && step.type !== null,
  );

  return (
    <ol className="divide-y">
      {steps.map((step) => {
        const value = step.name ? output[step.name] : undefined;
        const summary = getSummary(step, value, error);
        if (!step.hasValue) {
          return (
            <li key={step.key}>
              <Row step={step} summary={summary} />
            </li>
          );
        }

        return (
          <li key={step.key}>
            <Collapsible defaultOpen={step === lastWithValue}>
              <CollapsibleTrigger className="group w-full outline-none transition-colors duration-150 hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset">
                <Row step={step} summary={summary}>
                  <ChevronRightIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-90 motion-reduce:transition-none"
                  />
                </Row>
              </CollapsibleTrigger>
              <CollapsibleContent className="px-4 pb-4 sm:pl-16">
                <div className="max-h-96 overflow-auto rounded-md bg-muted/60 p-3 text-sm">
                  <ReadableValue value={getMainValue(step.type, value)} />
                </div>
              </CollapsibleContent>
            </Collapsible>
          </li>
        );
      })}
    </ol>
  );
};
