import { isTriggerType } from "@/features/editor/lib/node-catalog";
import { getStepLabel } from "@/features/editor/lib/step-name";
import { readSetData } from "@/features/executions/components/set-data/config";
import { asRecord } from "@/features/executions/lib/record";
import type {
  StepResult,
  StepResultStatus,
} from "@/features/executions/lib/step-summary";
import { getTriggerVariableName } from "@/features/executions/lib/variable-name";
import {
  buildExecutionPlan,
  type PlanConnection,
} from "@/features/executions/lib/workflow-plan";
import { type ExecutionStatus, NodeType } from "@/generated/prisma/enums";

type RunNode = { id: string; type: string; data: unknown };

type Run = {
  status: ExecutionStatus;
  output: unknown;
  isWorkflowChanged: boolean;
};

const splitFailedSteps = (
  values: Record<string, unknown>,
  status: ExecutionStatus,
) => {
  const { _failed, ...output } = values;
  if (status !== "FAILED" || !_failed || typeof _failed !== "object") {
    return { output: values, failed: new Map<string, string>() };
  }
  return {
    output,
    failed: new Map(
      Object.entries(_failed).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    ),
  };
};

export const withoutFailedSteps = (output: unknown, status: ExecutionStatus) =>
  output && typeof output === "object" && !Array.isArray(output)
    ? splitFailedSteps(asRecord(output), status).output
    : output;

const getResultName = ({ type, data }: RunNode): string | null => {
  const name = isTriggerType(type)
    ? getTriggerVariableName(type)
    : asRecord(data).variableName;
  return typeof name === "string" && name ? name : null;
};

const orderNodes = (
  nodes: RunNode[],
  connections: PlanConnection[],
  output: Record<string, unknown>,
) => {
  const startNode = nodes.find((node) => {
    const name = getResultName(node);
    return isTriggerType(node.type) && name !== null && name in output;
  });
  try {
    return buildExecutionPlan(nodes, connections, startNode?.id);
  } catch {
    return nodes.filter((node) => {
      const name = getResultName(node);
      return name !== null && name in output;
    });
  }
};

export const orderWrittenValues = (output: unknown, nodes: RunNode[]) => {
  const values = asRecord(output);
  const ordered = { ...values };
  for (const node of nodes) {
    const name = getResultName(node);
    if (node.type !== NodeType.SET_DATA || !name || !(name in values)) continue;
    const value = values[name];
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;

    const record = asRecord(value);
    const written = readSetData(asRecord(node.data)).fields.flatMap((field) =>
      Object.hasOwn(record, field.name)
        ? [[field.name, record[field.name]]]
        : [],
    );
    ordered[name] = { ...Object.fromEntries(written), ...record };
  }
  return output && typeof output === "object" ? ordered : output;
};

export const getStepResults = (
  nodes: RunNode[],
  connections: PlanConnection[],
  { status, output: stored, isWorkflowChanged }: Run,
): StepResult[] => {
  const { _warnings, _skipped, ...values } = asRecord(stored);
  const { output, failed } = splitFailedSteps(values, status);
  const passedBy = new Set(Array.isArray(_skipped) ? _skipped : []);
  const plan = orderNodes(nodes, connections, output);
  const knownFailures = new Set(plan.filter(({ id }) => failed.has(id)));
  const guessedFailure =
    knownFailures.size === 0 && status === "FAILED" && !isWorkflowChanged
      ? plan.find((node) => {
          const name = getResultName(node);
          return (
            !isTriggerType(node.type) &&
            !passedBy.has(name ?? node.type) &&
            !(name && name in output)
          );
        })
      : undefined;
  let hasFailed = knownFailures.size > 0;

  const steps = plan.map((node): StepResult => {
    const name = getResultName(node);
    const isFailed = knownFailures.has(node) || node === guessedFailure;
    const hasValue = !isFailed && name !== null && name in output;
    let result: StepResultStatus = "unknown";
    if (isFailed) result = "failed";
    else if (hasValue || isTriggerType(node.type)) result = "done";
    else if (passedBy.has(name ?? node.type)) result = "other_path";
    else if (hasFailed) result = "skipped";
    if (isFailed) hasFailed = true;
    const error = failed.get(node.id);

    return {
      key: node.id,
      type: node.type,
      label: getStepLabel(node),
      name,
      status: result,
      hasValue,
      ...(error ? { error } : {}),
    };
  });

  const known = new Set(steps.map(({ name }) => name));
  const removed = Object.keys(output)
    .filter((name) => !known.has(name))
    .map(
      (name): StepResult => ({
        key: `removed-${name}`,
        type: null,
        label: "Step no longer in this workflow",
        name,
        status: "done",
        hasValue: true,
      }),
    );
  return [...steps, ...removed];
};
