import { NonRetriableError } from "inngest";
import { nodeStepId } from "@/features/executions/lib/step-id";
import type { NodeExecutor } from "@/features/executions/types";
import { isWaitSeconds, WAIT_CONFIG } from "./config";

type WaitData = { variableName?: string; seconds?: unknown };

const LABEL = "Wait step";

export const waitExecutor: NodeExecutor<WaitData> = async ({
  data,
  nodeId,
  context,
  step,
}) => {
  const { variableName, seconds } = data;
  if (!isWaitSeconds(seconds)) {
    throw new NonRetriableError(
      `${LABEL}: Choose a time from ${WAIT_CONFIG.minSeconds} to ${WAIT_CONFIG.maxSeconds} seconds in its settings.`,
    );
  }
  if (!variableName) {
    throw new NonRetriableError(`${LABEL}: Variable name is required.`);
  }

  await step.sleep(nodeStepId("wait", nodeId), seconds * 1_000);
  return { ...context, [variableName]: { [WAIT_CONFIG.outputField]: seconds } };
};
