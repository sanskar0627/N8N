import { describeFailedStep } from "@/features/executions/lib/announce-failure";
import { createBranchTracker } from "@/features/executions/lib/branch-tracker";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { publishNodeStatus } from "@/features/executions/lib/status-bus";
import { findStepDependencies } from "@/features/executions/lib/step-dependencies";
import { findStepWarnings } from "@/features/executions/lib/step-warnings";
import { getStepVariable } from "@/features/executions/lib/variable-name";
import type {
  PlanConnection,
  PlanNode,
} from "@/features/executions/lib/workflow-plan";
import type { WorkflowContext } from "@/features/executions/types";

export const MAX_STEPS_AT_ONCE = 5;

export type StepFailure<T extends PlanNode = PlanNode> = {
  node: T;
  error: unknown;
};

export const describeOutcome = (failures: StepFailure[]) => {
  const [first] = failures;
  if (!first) return {};
  return {
    error: first.error,
    failedStep: describeFailedStep(first.node),
    failed: Object.fromEntries(
      failures.map(({ node, error }) => [node.id, toUserErrorMessage(error)]),
    ),
  };
};

export type StepsOutcome<T extends PlanNode = PlanNode> = {
  context: WorkflowContext;
  warnings: string[];
  skipped: string[];
  failures: StepFailure<T>[];
};

type RunStepsParams<T extends PlanNode> = {
  workflowId: string;
  executionId: string;
  nodes: T[];
  connections: PlanConnection[];
  initialData?: WorkflowContext;
  maxAtOnce?: number;
  runStep: (node: T, context: WorkflowContext) => Promise<WorkflowContext>;
};

const pickOwnResult = (
  node: PlanNode,
  result: WorkflowContext,
): WorkflowContext => {
  const name = getStepVariable(node);
  return name && Object.hasOwn(result, name) ? { [name]: result[name] } : {};
};

export const runSteps = async <T extends PlanNode>({
  workflowId,
  executionId,
  nodes,
  connections,
  initialData = {},
  maxAtOnce = MAX_STEPS_AT_ONCE,
  runStep,
}: RunStepsParams<T>): Promise<StepsOutcome<T>> => {
  const branches = createBranchTracker(nodes, connections);
  const { waitsFor, sees } = findStepDependencies(nodes, connections);
  const results = new Map<string, WorkflowContext>();
  const warnings = new Map<string, string[]>();
  const failures: StepFailure<T>[] = [];
  const waiting = new Set(nodes);
  const running = new Map<string, Promise<void>>();

  const collectResults = (
    isVisible: (nodeId: string) => boolean,
  ): WorkflowContext =>
    Object.fromEntries([
      ...Object.entries(initialData),
      ...nodes.flatMap(({ id }) =>
        isVisible(id) ? Object.entries(results.get(id) ?? {}) : [],
      ),
    ]);

  const publish = (
    nodeId: string,
    status: Omit<
      Parameters<typeof publishNodeStatus>[1],
      "executionId" | "nodeId"
    >,
  ) => publishNodeStatus(workflowId, { executionId, nodeId, ...status });

  const run = async (node: T) => {
    publish(node.id, { status: "loading" });
    try {
      const visible = sees(node.id);
      const context = collectResults((id) => visible.has(id));
      warnings.set(
        node.id,
        findStepWarnings(
          node,
          context,
          branches.getSkippedNames((id) => visible.has(id)),
        ),
      );
      const result = await runStep(node, context);
      const { branch, skippedIds } = branches.finish(node, result);
      results.set(node.id, pickOwnResult(node, result));
      publish(node.id, { status: "success", ...(branch ? { branch } : {}) });
      for (const id of skippedIds) publish(id, { status: "skipped" });
    } catch (error) {
      failures.push({ node, error });
      publish(node.id, { status: "error", error: toUserErrorMessage(error) });
    } finally {
      running.delete(node.id);
    }
  };

  const startReadySteps = () => {
    for (const node of waiting) {
      if (running.size >= maxAtOnce || failures.length > 0) return;
      if (branches.isSkipped(node.id)) {
        waiting.delete(node);
        continue;
      }
      const isReady = [...waitsFor(node.id)].every(
        (id) => results.has(id) || branches.isSkipped(id),
      );
      if (!isReady) continue;
      waiting.delete(node);
      running.set(node.id, run(node));
    }
  };

  startReadySteps();
  while (running.size > 0) {
    await Promise.race(running.values());
    startReadySteps();
  }

  return {
    context: collectResults(() => true),
    warnings: nodes.flatMap(({ id }) => warnings.get(id) ?? []),
    skipped: branches.getSkippedNames(),
    failures,
  };
};
