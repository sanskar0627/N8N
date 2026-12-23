import type { GetStepTools, Inngest } from "inngest";

export type WorkflowContext = Record<string, unknown>;

export type StepTools = GetStepTools<Inngest.Any>;

export interface NodeExecutionParams<TData = Record<string, unknown>> {
  data: TData;
  nodeId: string;
  workflowId: string;
  userId: string;
  context: WorkflowContext;
  step: StepTools;
  signal?: AbortSignal;
  executionId?: string;
  hops?: number;
}

export type NodeExecutor<TData = Record<string, unknown>> = (
  params: NodeExecutionParams<TData>,
) => Promise<WorkflowContext>;
