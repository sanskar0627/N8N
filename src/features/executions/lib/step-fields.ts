import { asRecord } from "@/features/executions/lib/record";

export type StepField = {
  id: string;
  name: string;
  type: string;
  value: string;
};

export type ServiceField = {
  id: string;
  name: string;
  type: string;
  hint: string;
  isRequired?: boolean;
};

export const MAX_STEP_FIELDS = 200;

const text = (value: unknown) => (typeof value === "string" ? value : "");

export const readStepFields = (value: unknown): StepField[] =>
  (Array.isArray(value) ? value.slice(0, MAX_STEP_FIELDS) : [])
    .map(asRecord)
    .map(({ id, name, type, value }) => ({
      id: text(id),
      name: text(name),
      type: text(type),
      value: text(value),
    }))
    .filter(({ name }) => name.trim() !== "");

export const mergeServiceFields = (
  saved: readonly StepField[],
  known: readonly ServiceField[],
): { fields: StepField[]; removed: StepField[] } => {
  const matches = new Map<string, StepField>();
  for (const field of known) {
    const match =
      saved.find((entry) => entry.id !== "" && entry.id === field.id) ??
      saved.find((entry) => entry.id === "" && entry.name === field.name) ??
      (field.type === "title"
        ? saved.find((entry) => entry.id === "" && entry.type === "title")
        : undefined);
    if (match) matches.set(field.id, match);
  }
  const used = new Set(matches.values());

  return {
    fields: known.map(({ id, name, type }) => ({
      id,
      name,
      type,
      value: matches.get(id)?.value ?? "",
    })),
    removed: saved.filter((entry) => entry.value.trim() && !used.has(entry)),
  };
};
