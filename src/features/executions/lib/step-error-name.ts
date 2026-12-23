import { withoutStepPrefix } from "@/features/executions/lib/step-summary";

export const addStepName = (error: unknown, stepName: string) => {
  if (
    !stepName ||
    !(error instanceof Error) ||
    !error.message ||
    error.name.startsWith("PrismaClient") ||
    error.message.startsWith(`The "${stepName}" step `)
  ) {
    return error;
  }
  const shownName = stepName.replaceAll('"', "'");
  error.message = `"${shownName}" step: ${withoutStepPrefix(error.message)}`;
  return error;
};
