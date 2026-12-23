import { NonRetriableError } from "inngest";
import { nodeStepId } from "@/features/executions/lib/step-id";
import type { NodeExecutor } from "@/features/executions/types";
import { getConditionProblem } from "./config";
import { evaluateCondition } from "./evaluate";

type ConditionData = {
  variableName?: string;
  rules?: unknown;
  match?: unknown;
  matchCase?: unknown;
};

const LABEL = "Condition step";

export const conditionExecutor: NodeExecutor<ConditionData> = async ({
  data,
  nodeId,
  context,
  step,
}) => {
  const { variableName } = data;
  const problem = getConditionProblem(data.rules);
  if (problem) {
    throw new NonRetriableError(
      `${LABEL}: ${problem}. Open its settings to finish it.`,
    );
  }
  if (!variableName) {
    throw new NonRetriableError(`${LABEL}: Variable name is required`);
  }

  return await step.run(nodeStepId("condition", nodeId), async () => {
    const result = evaluateCondition(data, context);
    return {
      ...context,
      [variableName]: { result, matched: result ? "yes" : "no" },
    };
  });
};
