import { getNodeLabel } from "./node-definitions";

export const STEP_NAME_FIELD = "stepName";
export const MAX_STEP_NAME = 60;

const cleanStepName = (value: unknown) =>
  typeof value === "string"
    ? value
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, MAX_STEP_NAME)
        .toWellFormed()
        .trim()
    : "";

type NamedStep = {
  type?: string | null;
  data?: unknown;
};

export const getStepName = ({ data }: Pick<NamedStep, "data">) =>
  cleanStepName((data as Record<string, unknown> | null)?.[STEP_NAME_FIELD]);

export const getStepLabel = (step: NamedStep) =>
  getStepName(step) || getNodeLabel(step.type);

const COPY_SUFFIX = " (copy)";

export const getStepCopyName = (step: Pick<NamedStep, "data">) => {
  const name = getStepName(step);
  if (!name || name.endsWith(COPY_SUFFIX)) return name;
  return `${name.slice(0, MAX_STEP_NAME - COPY_SUFFIX.length)}${COPY_SUFFIX}`;
};

export const toStepNameData = (value: string) => ({
  [STEP_NAME_FIELD]: cleanStepName(value) || undefined,
});
