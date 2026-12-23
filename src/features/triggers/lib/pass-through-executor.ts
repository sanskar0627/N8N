import { nodeStepId } from "@/features/executions/lib/step-id";
import type { NodeExecutor } from "@/features/executions/types";

export const createTriggerExecutor =
  (name: string): NodeExecutor =>
  ({ nodeId, context, step }) =>
    step.run(
      nodeStepId(name, nodeId),
      async () => context,
    ) as ReturnType<NodeExecutor>;
