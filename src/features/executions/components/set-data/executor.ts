import { NonRetriableError } from "inngest";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { resolveTemplate } from "@/features/executions/lib/template";
import type { NodeExecutor } from "@/features/executions/types";
import { getSetDataProblem, readSetData, SET_DATA_CONFIG } from "./config";

const LABEL = "Write text step";

export const setDataExecutor: NodeExecutor = async ({
  data,
  nodeId,
  context,
  step,
}) => {
  const { variableName } = data;
  const problem = getSetDataProblem(data);
  if (problem) {
    throw new NonRetriableError(
      `${LABEL}: ${problem}. Open its settings to finish it.`,
    );
  }
  if (typeof variableName !== "string" || !variableName) {
    throw new NonRetriableError(`${LABEL}: Variable name is required.`);
  }

  return await step.run(nodeStepId("set-data", nodeId), async () => {
    const { mode, content, fields } = readSetData(data);
    const value =
      mode === "text"
        ? {
            [SET_DATA_CONFIG.textField]: resolveTemplate(
              content,
              context,
              "text",
            ),
          }
        : Object.fromEntries(
            fields.map((field) => [
              field.name,
              resolveTemplate(field.value, context, field.name),
            ]),
          );
    return { ...context, [variableName]: value };
  });
};
