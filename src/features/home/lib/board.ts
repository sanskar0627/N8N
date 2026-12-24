import {
  getNodeDefinition,
  isTriggerType,
} from "@/features/editor/lib/node-definitions";
import { getStepLabel } from "@/features/editor/lib/step-name";
import { getBranch } from "@/features/executions/lib/branches";
import { asRecord } from "@/features/executions/lib/record";
import { redactExecutionOutput } from "@/features/executions/lib/redact-execution-output";
import type { NodeRunStatus } from "@/features/executions/lib/run-state";
import { getStepResults } from "@/features/executions/lib/step-results";
import {
  getMainValue,
  type StepResult,
  summarizeStepValue,
  withoutStepPrefix,
} from "@/features/executions/lib/step-summary";
import {
  buildTemplateGraph,
  type WorkflowTemplate,
} from "@/features/workflows/templates";
import { NodeType } from "@/generated/prisma/enums";
import { describeSetup, type WorkflowSteps } from "./attention";
import type { Board, BoardRun, BoardStep, ExampleBoard } from "./board-layout";

const RESULT_LENGTH = 420;
const PLAIN_ANSWER = /^Answered with status 2\d\d: /;

export type RunRow = BoardRun & { workflowId: string; output: unknown };

export type ConnectionRow = {
  id: string;
  workflowId: string;
  fromNodeId: string;
  toNodeId: string;
  fromOutput: string;
};

const STEP_STATUS: Record<StepResult["status"], NodeRunStatus | null> = {
  done: "success",
  failed: "error",
  other_path: "skipped",
  skipped: null,
  unknown: null,
};

const shorten = (text: string) => {
  const clean = text.replace(/\n{3,}/g, "\n\n").trim();
  return clean.length > RESULT_LENGTH
    ? `${clean.slice(0, RESULT_LENGTH).toWellFormed().trimEnd()}…`
    : clean;
};

const describeStep = (
  { type, status, hasValue, error }: StepResult,
  value: unknown,
  runError: string | null,
) => {
  if (status === "failed") {
    return withoutStepPrefix(error ?? runError ?? "This step failed");
  }
  if (status === "other_path") return "Skipped this time";
  return hasValue && type !== NodeType.MANUAL_TRIGGER
    ? summarizeStepValue(type, value).replace(PLAIN_ANSWER, "")
    : "";
};

const findResult = (steps: StepResult[], output: Record<string, unknown>) => {
  const step = steps.findLast(
    ({ type, hasValue, status }) =>
      hasValue && status === "done" && type !== null && !isTriggerType(type),
  );
  if (!step?.name) return null;
  const value = output[step.name];
  const main = getMainValue(step.type, value);
  const text = shorten(
    typeof main === "string" ? main : summarizeStepValue(step.type, value),
  );
  return text ? { label: step.label, text } : null;
};

const findStart = (nodes: WorkflowSteps["nodes"]): Board["start"] => {
  const triggers = nodes.filter(({ type }) => isTriggerType(type));
  if (triggers.length === 0) return null;
  return triggers.some(({ type }) => type === NodeType.MANUAL_TRIGGER)
    ? {}
    : { triggerId: triggers[0].id };
};

const toBoardStep = ({
  id,
  type,
  data,
  position,
}: WorkflowSteps["nodes"][number]): BoardStep => ({
  id,
  icon: getNodeDefinition(type)?.icon ?? "globe",
  label: getStepLabel({ type, data }),
  isTrigger: isTriggerType(type),
  x: Number(position?.x) || 0,
  y: Number(position?.y) || 0,
  status: null,
  note: "",
});

export const buildBoard = ({
  id,
  name,
  updatedAt,
  nodes,
  connections,
  run,
}: {
  id: string;
  name: string;
  updatedAt: Date;
  nodes: WorkflowSteps["nodes"];
  connections: ConnectionRow[];
  run: RunRow | null;
}): Board => {
  const steps = nodes.filter(({ type }) => type !== NodeType.INITIAL);
  const typeById = new Map(steps.map((node) => [node.id, node.type]));
  const board: Board = {
    id,
    name,
    updatedAt,
    steps: steps.map(toBoardStep),
    edges: connections.flatMap(({ id, fromNodeId, toNodeId, fromOutput }) =>
      typeById.has(fromNodeId) && typeById.has(toNodeId)
        ? [
            {
              id,
              source: fromNodeId,
              target: toNodeId,
              branch: getBranch(typeById.get(fromNodeId), fromOutput),
            },
          ]
        : [],
    ),
    run: null,
    result: null,
    setup: describeSetup(steps),
    start: findStart(steps),
  };
  if (!run) return board;

  board.run = {
    id: run.id,
    status: run.status,
    startedAt: run.startedAt,
    error: run.error,
  };
  if (run.status === "RUNNING") return board;

  const results = getStepResults(
    steps.map(({ id, type, data }) => ({ id, type: type ?? "", data })),
    connections,
    {
      status: run.status,
      output: run.output,
      isWorkflowChanged: updatedAt > run.startedAt,
    },
  );
  const output = asRecord(redactExecutionOutput(run.output));
  const resultById = new Map(results.map((result) => [result.key, result]));
  board.steps = board.steps.map((step) => {
    const result = resultById.get(step.id);
    return result
      ? {
          ...step,
          status: STEP_STATUS[result.status],
          note: describeStep(
            result,
            result.name ? output[result.name] : undefined,
            run.error,
          ),
        }
      : step;
  });
  board.result = findResult(results, output);
  return board;
};

export const buildExampleBoard = (
  template: WorkflowTemplate,
  needs: string[],
): ExampleBoard => {
  let count = 0;
  const { nodes, edges } = buildTemplateGraph(
    template,
    () => `${template.id}-${count++}`,
  );
  const typeById = new Map(nodes.map(({ id, type }) => [id, type]));
  return {
    id: template.id,
    name: template.name,
    benefit: template.benefit,
    needs,
    steps: nodes.map(toBoardStep),
    edges: edges.map(({ source, target, sourceHandle }) => ({
      id: `${source}-${target}`,
      source,
      target,
      branch: getBranch(typeById.get(source), sourceHandle),
    })),
  };
};
