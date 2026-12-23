"use client";

import {
  AlertCircleIcon,
  CheckIcon,
  Loader2Icon,
  PlayIcon,
} from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CopyButton } from "@/features/editor/components/copy-button";
import {
  NodeDialog,
  NodeDialogBody,
  NodeDialogFooter,
} from "@/features/editor/components/node-dialog";
import { useEditor } from "@/features/editor/context";
import {
  getNodeDefinition,
  getSetupProblem,
  lowerFirst,
} from "@/features/editor/lib/node-catalog";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { getStepLabel } from "@/features/editor/lib/step-name";
import {
  buildContextFromVariables,
  extractTemplateVariables,
} from "@/features/executions/lib/template-variables";
import {
  formatTestOutput,
  truncateForDisplay,
} from "@/features/executions/lib/test-output";
import { useExecuteNode } from "../hooks/use-execute-node";

type TestResult =
  | { status: "idle" }
  | { status: "running" }
  | { status: "success"; output: string }
  | { status: "error"; error: string };

const sampleValues = new Map<string, Record<string, string>>();

export const TestNodeDialog = ({ node, onClose }: StepDialogProps) => {
  const id = useId();
  const { workflowId, save, openSettings } = useEditor();
  const executeNode = useExecuteNode();
  const [variables] = useState(() => extractTemplateVariables(node.data));
  const [values, setValues] = useState<Record<string, string>>(
    () => sampleValues.get(node.id) ?? {},
  );
  const [result, setResult] = useState<TestResult>({ status: "idle" });

  const definition = getNodeDefinition(node.type);
  const label = getStepLabel(node);
  const setupProblem = getSetupProblem(node.type, node.data);
  const isRunning = result.status === "running";

  const runTest = async (event: FormEvent) => {
    event.preventDefault();
    if (isRunning) return;
    setResult({ status: "running" });

    const saved = await save();
    if (!saved.ok) {
      setResult({
        status: "error",
        error: `The workflow couldn't be saved, so the test didn't run. ${saved.error}`,
      });
      return;
    }

    try {
      const data = await executeNode.mutateAsync({
        workflowId,
        nodeId: node.id,
        mockContext: buildContextFromVariables(
          Object.fromEntries(
            variables.map((variable) => [variable, values[variable] ?? ""]),
          ),
        ),
        nodeType: node.type,
        nodeData: node.data,
      });
      setResult({
        status: "success",
        output: formatTestOutput(data.output, node.data.variableName),
      });
    } catch (error) {
      setResult({
        status: "error",
        error: error instanceof Error ? error.message : "The test failed",
      });
    }
  };

  const updateValue = (variable: string, value: string) => {
    const next = { ...values, [variable]: value };
    sampleValues.set(node.id, next);
    setValues(next);
  };

  return (
    <NodeDialog
      icon={definition?.icon ?? "globe"}
      title={`Test ${label}`}
      description="Runs only this step, for real: requests and messages are sent."
      onClose={onClose}
    >
      {(requestClose) =>
        setupProblem ? (
          <>
            <NodeDialogBody>
              <p className="text-sm text-muted-foreground">
                This step isn&apos;t ready to test yet:{" "}
                {lowerFirst(setupProblem)}.
              </p>
            </NodeDialogBody>
            <NodeDialogFooter>
              <Button type="button" onClick={() => openSettings(node.id)}>
                Set up step
              </Button>
            </NodeDialogFooter>
          </>
        ) : (
          <form onSubmit={runTest} className="flex min-h-0 flex-1 flex-col">
            <NodeDialogBody>
              {variables.length > 0 && (
                <fieldset className="space-y-4">
                  <legend className="mb-3 text-sm text-muted-foreground">
                    Give sample values for the data this step uses. Text or JSON
                    both work.
                  </legend>
                  {variables.map((variable) => (
                    <div key={variable} className="space-y-2">
                      <Label
                        htmlFor={`${id}-${variable}`}
                        className="font-mono text-xs break-all"
                      >
                        {variable}
                      </Label>
                      <Textarea
                        id={`${id}-${variable}`}
                        rows={1}
                        value={values[variable] ?? ""}
                        onChange={(event) =>
                          updateValue(variable, event.target.value)
                        }
                        disabled={isRunning}
                        className="min-h-9 resize-y font-mono text-sm"
                      />
                    </div>
                  ))}
                </fieldset>
              )}

              {result.status === "idle" && variables.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  This step doesn&apos;t use data from other steps, so there is
                  nothing to fill in.
                </p>
              )}
              <TestResultView result={result} />
            </NodeDialogBody>
            <NodeDialogFooter note="Unsaved changes are saved first.">
              <Button type="button" variant="outline" onClick={requestClose}>
                Close
              </Button>
              <Button type="submit" disabled={isRunning}>
                {isRunning ? (
                  <Loader2Icon aria-hidden className="animate-spin" />
                ) : (
                  <PlayIcon aria-hidden />
                )}
                {isRunning ? "Running..." : "Run test"}
              </Button>
            </NodeDialogFooter>
          </form>
        )
      }
    </NodeDialog>
  );
};

const TestResultView = ({ result }: { result: TestResult }) => {
  if (result.status === "idle" || result.status === "running") return null;

  if (result.status === "error") {
    return (
      <div
        role="alert"
        className="flex gap-2.5 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
      >
        <AlertCircleIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <p className="min-w-0 break-words whitespace-pre-wrap">
          {result.error}
        </p>
      </div>
    );
  }

  const { text, isTruncated } = truncateForDisplay(result.output);
  return (
    <section aria-label="Result" className="rounded-md border">
      <div className="flex items-center justify-between gap-2 border-b py-1.5 pr-1.5 pl-3">
        <output className="flex items-center gap-2 text-sm font-medium text-green-700">
          <CheckIcon aria-hidden className="size-4" />
          It worked
        </output>
        <CopyButton
          text={result.output}
          label="Copy result"
          size="sm"
          variant="ghost"
        />
      </div>
      <pre className="max-h-72 overflow-auto p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
        {text}
      </pre>
      {isTruncated && (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          Only the start is shown. Copy the result to get all of it.
        </p>
      )}
    </section>
  );
};
