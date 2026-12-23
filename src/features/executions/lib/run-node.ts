import { NonRetriableError } from "inngest";
import { hydrateNodeData } from "@/features/credentials/lib/hydrate-ai-node-data";
import { getStepName } from "@/features/editor/lib/step-name";
import { getExecutor } from "@/features/executions/lib/executor-registry";
import { asRecord } from "@/features/executions/lib/record";
import { addStepName } from "@/features/executions/lib/step-error-name";
import { wait } from "@/features/executions/lib/webhook-message";
import type { StepTools, WorkflowContext } from "@/features/executions/types";
import type { NodeType } from "@/generated/prisma/enums";

export const NODE_TIMEOUT_MS = 60_000;

export const withTimeout = async <T>(
  work: () => Promise<T> | T,
  controller: AbortController,
  timeoutMs = NODE_TIMEOUT_MS,
  label = "This step",
): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new NonRetriableError(
          `${label} took longer than ${Math.round(timeoutMs / 1000)} seconds and was stopped.`,
        ),
      );
      controller.abort();
    }, timeoutMs);
  });

  try {
    return await Promise.race([Promise.resolve().then(work), deadline]);
  } finally {
    clearTimeout(timer);
  }
};

const createInlineStep = (signal: AbortSignal) =>
  ({
    run: async <T>(_id: string, fn: () => Promise<T> | T) => await fn(),
    sleep: (_id: string, milliseconds: number) => wait(milliseconds, signal),
  }) as unknown as StepTools;

type RunNodeParams = {
  node: { id: string; type: string; data?: unknown };
  workflowId: string;
  userId: string;
  context: WorkflowContext;
  executionId?: string;
  timeoutMs?: number;
  hops?: number;
  step?: StepTools;
};

export const runNode = async ({
  node,
  workflowId,
  userId,
  context,
  executionId,
  timeoutMs,
  hops,
  step,
}: RunNodeParams): Promise<WorkflowContext> => {
  const controller = new AbortController();
  const { variableName } = asRecord(node.data);
  const stepName = getStepName(node);
  const shownName = stepName || variableName;
  const label = shownName ? `The "${shownName}" step` : undefined;
  const execute = async (tools: StepTools) =>
    getExecutor(node.type as NodeType)({
      data: await hydrateNodeData({
        nodeType: node.type as NodeType,
        data: asRecord(node.data),
        userId,
      }),
      nodeId: node.id,
      workflowId,
      userId,
      context,
      step: tools,
      signal: controller.signal,
      executionId,
      hops,
    });

  const timedStep = step
    ? ({
        run: (id: string, fn: () => Promise<unknown>) =>
          step.run(id, () => withTimeout(fn, controller, timeoutMs, label)),
        sleep: (id: string, milliseconds: number) =>
          step.sleep(id, milliseconds),
      } as unknown as StepTools)
    : null;

  try {
    return await (timedStep
      ? execute(timedStep)
      : withTimeout(
          () => execute(createInlineStep(controller.signal)),
          controller,
          timeoutMs,
          label,
        ));
  } catch (error) {
    throw addStepName(error, stepName);
  }
};
