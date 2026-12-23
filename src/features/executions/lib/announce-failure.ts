import { getNodeDefinition } from "@/features/editor/lib/node-definitions";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { asRecord } from "@/features/executions/lib/record";
import type { RunFailure } from "@/features/triggers/server/failure-alerts";

export const describeFailedStep = (node?: { type: string; data?: unknown }) => {
  const label = getNodeDefinition(node?.type)?.label;
  if (!label) return "";
  const { variableName } = asRecord(node?.data);
  return typeof variableName === "string" && variableName
    ? `${label} (${variableName})`
    : label;
};

export const announceFailure = (failure: RunFailure) => {
  void import("@/features/triggers/server/failure-alerts")
    .then(({ alertAboutFailure }) => alertAboutFailure(failure))
    .catch((error) => {
      console.error(
        "[failure alerts] could not check who to tell:",
        toUserErrorMessage(error),
      );
    });
};
