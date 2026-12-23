"use client";

import { AlertTriangleIcon, CheckIcon, CopyIcon } from "lucide-react";
import Link from "next/link";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BackLink } from "@/components/back-link";
import { LocalDateTime, RelativeTime } from "@/components/relative-time";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useSuspenseExecution } from "../hooks/use-executions";
import { formatExecutionDuration } from "../lib/format-execution";
import { type StepResult, withoutStepPrefix } from "../lib/step-summary";
import { ExecutionStatusBadge } from "./execution-status";
import {
  getOutputPreview,
  splitOutputWarnings,
  splitSkippedSteps,
} from "./execution-view-utils";
import { StepResults } from "./step-results";

const KEYBOARD_SCROLL = { tabIndex: 0 };

const Fact = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <div className="min-w-0">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 text-sm">{children}</dd>
  </div>
);

const CopyButton = ({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it instead.");
    }
  };

  return (
    <Button variant="outline" size="sm" onClick={copy}>
      {copied ? <CheckIcon /> : <CopyIcon />}
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </Button>
  );
};

const VIEWS = { steps: "Step by step", raw: "Raw data" } as const;

const OutputCard = ({
  output,
  steps,
  error,
  isWorkflowChanged,
}: {
  output: unknown;
  steps: StepResult[];
  error: string | null;
  isWorkflowChanged: boolean;
}) => {
  const [view, setView] = useState<keyof typeof VIEWS>(
    steps.length > 0 ? "steps" : "raw",
  );
  const { warnings, value } = useMemo(() => {
    const { warnings, value } = splitOutputWarnings(output);
    return { warnings, value: splitSkippedSteps(value).value };
  }, [output]);
  const text = useMemo(() => JSON.stringify(value, null, 2), [value]);
  const preview = getOutputPreview(text);

  return (
    <Card className="gap-0 overflow-hidden py-0 shadow-none">
      <div className="flex min-h-14 items-center justify-between gap-3 border-b px-4 py-2">
        <h2 className="text-sm font-medium">What happened</h2>
        {steps.length > 0 && (
          <fieldset className="flex rounded-md border p-0.5">
            <legend className="sr-only">Show the result as</legend>
            {Object.entries(VIEWS).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                size="xs"
                variant={view === key ? "secondary" : "ghost"}
                aria-pressed={view === key}
                onClick={() => setView(key as keyof typeof VIEWS)}
              >
                {label}
              </Button>
            ))}
          </fieldset>
        )}
      </div>
      {warnings.length > 0 && (
        <div className="border-b bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <h3 className="font-medium">Some values may be missing</h3>
          <ul className="mt-1 max-h-40 space-y-0.5 overflow-auto">
            {warnings.map((warning) => (
              <li key={warning} className="break-words">
                {warning}
              </li>
            ))}
          </ul>
        </div>
      )}
      {view === "steps" ? (
        <>
          <StepResults
            steps={steps}
            output={value as Record<string, unknown>}
            error={error}
          />
          {isWorkflowChanged && (
            <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
              The workflow was changed after this run, so some steps may look
              different now.
            </p>
          )}
        </>
      ) : (
        <CardContent className="space-y-3 p-4">
          <div className="flex justify-end">
            <CopyButton text={text} />
          </div>
          <pre
            {...KEYBOARD_SCROLL}
            className="max-h-[32rem] overflow-auto rounded-md bg-muted p-3 font-mono text-xs leading-relaxed outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {preview.text}
          </pre>
          {preview.isTruncated && (
            <p className="text-xs text-muted-foreground">
              This output is large, so only the start is shown. Copy includes
              everything.
            </p>
          )}
        </CardContent>
      )}
    </Card>
  );
};

export const ExecutionView = ({ executionId }: { executionId: string }) => {
  const { data: execution } = useSuspenseExecution(executionId);
  const { workflow, status, error, output } = execution;
  const duration = formatExecutionDuration(
    execution.startedAt,
    execution.completedAt,
  );
  const hasOutput = output !== null && output !== undefined;

  return (
    <div className="space-y-4">
      <div>
        <BackLink href="/executions">Runs</BackLink>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="min-w-0 text-xl font-semibold tracking-tight break-words">
              {workflow.name}
            </h1>
            <span aria-live="polite">
              <ExecutionStatusBadge status={status} />
            </span>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/executions?workflowId=${workflow.id}`}>
                All runs
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/workflows/${workflow.id}`}>Open workflow</Link>
            </Button>
          </div>
        </div>
      </div>

      <Card className="py-4 shadow-none">
        <CardContent className="px-4">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Fact label="Started">
              <LocalDateTime value={execution.startedAt} />
              <span className="block text-xs text-muted-foreground">
                <RelativeTime value={execution.startedAt} />
              </span>
            </Fact>
            <Fact label="Finished">
              {execution.completedAt ? (
                <LocalDateTime value={execution.completedAt} />
              ) : (
                "Not yet"
              )}
            </Fact>
            <Fact label="Duration">{duration ?? "–"}</Fact>
          </dl>
        </CardContent>
      </Card>

      {(status === "FAILED" || error) && (
        <Card className="border-red-200 bg-red-50 py-4 shadow-none">
          <CardContent className="space-y-3 px-4 text-red-900">
            <div className="flex gap-2.5">
              <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0 space-y-1">
                <h2 className="text-sm font-medium">This run failed</h2>
                <p className="max-h-60 overflow-auto text-sm break-words whitespace-pre-wrap">
                  {error
                    ? withoutStepPrefix(error)
                    : "No error message was recorded."}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {hasOutput ? (
        <OutputCard
          output={output}
          steps={execution.steps}
          error={error}
          isWorkflowChanged={execution.isWorkflowChanged}
        />
      ) : (
        status !== "FAILED" && (
          <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            {status === "RUNNING"
              ? "This run is still going. The result will appear here when it finishes."
              : "This run finished without any data."}
          </p>
        )
      )}
    </div>
  );
};
