import { readStepFields } from "@/features/executions/lib/step-fields";

export const SET_DATA_CONFIG = {
  icon: "text",
  textField: "text",
  maxText: 100_000,
  maxFields: 50,
  maxFieldName: 60,
} as const;

export type SetDataMode = "text" | "fields";

const PLAIN_NAME = /^[A-Za-z_$][\w$]*$/;
const TEMPLATE_WORDS = new Set([
  "as",
  "else",
  "false",
  "length",
  "null",
  "this",
  "true",
  "undefined",
]);
const REFUSED_NAMES = new Set(["__proto__", "constructor", "prototype"]);

const text = (value: unknown) => (typeof value === "string" ? value : "");

export const getFieldNameProblem = (name: string): string | null => {
  if (!name.trim()) return "Add a name";
  if (/[[\]{}"'`\\\p{Cc}]/u.test(name)) {
    return "Names can't contain quotes, brackets or braces";
  }
  if (name.length > SET_DATA_CONFIG.maxFieldName) {
    return `Use up to ${SET_DATA_CONFIG.maxFieldName} characters`;
  }
  return REFUSED_NAMES.has(name) ? "Choose another name" : null;
};

export const toFieldPath = (name: string) =>
  PLAIN_NAME.test(name) && !TEMPLATE_WORDS.has(name) ? name : `[${name}]`;

export const readSetData = (data: Record<string, unknown> | undefined) => ({
  mode: (data?.mode === "fields" ? "fields" : "text") as SetDataMode,
  content: text(data?.content),
  fields: readStepFields(data?.fields)
    .slice(0, SET_DATA_CONFIG.maxFields)
    .map(({ name, value }) => ({ name: name.trim(), value })),
});

export const getSetDataProblem = (
  data: Record<string, unknown>,
): string | null => {
  const { mode, content, fields } = readSetData(data);
  if (mode === "text") return content.trim() ? null : "Write some text";
  if (fields.length === 0) return "Add a value";
  const problem = fields.map(({ name }) => getFieldNameProblem(name));
  if (problem.some(Boolean)) return "Fix the name of a value";
  return new Set(fields.map(({ name }) => name)).size < fields.length
    ? "Give each value its own name"
    : null;
};

export const summarizeSetData = (data: Record<string, unknown>) => {
  const { mode, content, fields } = readSetData(data);
  return mode === "text"
    ? content.replace(/\{\{\s*(?:[#/][^{}]*|else)\s*\}\}/g, "").trim()
    : fields.map(({ name }) => name).join(", ");
};

export const describeSetDataOutputs = (data: Record<string, unknown>) => {
  const { mode, fields } = readSetData(data);
  if (mode === "text") {
    return [
      { path: SET_DATA_CONFIG.textField, description: "The text you wrote" },
    ];
  }
  return [
    ...fields
      .filter(({ name }) => !getFieldNameProblem(name))
      .map(({ name }) => ({
        path: toFieldPath(name),
        description: `The value called ${name}`,
      })),
    { path: "", helper: "json" as const, description: "All values as JSON" },
  ];
};
