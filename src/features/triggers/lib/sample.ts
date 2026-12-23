import { redactExecutionOutput } from "@/features/executions/lib/redact-execution-output";

const MAX_SAMPLE_LENGTH = 8_192;
const LIMITS = [
  { depth: 6, keys: 40, items: 3, text: 160 },
  { depth: 4, keys: 30, items: 2, text: 80 },
  { depth: 3, keys: 20, items: 1, text: 40 },
  { depth: 2, keys: 12, items: 1, text: 20 },
];
const MAX_KEY_LENGTH = 120;
const MAX_FIELDS = 40;

export type TriggerSample = {
  receivedAt: string;
  data: Record<string, unknown>;
};

const cleanText = (value: string) =>
  value.replaceAll("\u0000", "").toWellFormed();

const shrink = (
  value: unknown,
  limits: (typeof LIMITS)[number],
  depth = 0,
): unknown => {
  if (typeof value === "string") {
    const text = cleanText(value);
    return text.length > limits.text
      ? cleanText(`${text.slice(0, limits.text)}...`)
      : text;
  }
  if (!value || typeof value !== "object") return value ?? null;
  if (depth >= limits.depth) return Array.isArray(value) ? [] : {};
  if (Array.isArray(value)) {
    return value
      .slice(0, limits.items)
      .map((item) => shrink(item, limits, depth + 1));
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key.length <= MAX_KEY_LENGTH)
      .slice(0, limits.keys)
      .map(([key, child]) => [
        cleanText(key),
        shrink(child, limits, depth + 1),
      ]),
  );
};

export const buildSample = (
  data: Record<string, unknown>,
  receivedAt: Date,
): TriggerSample => {
  const redacted = redactExecutionOutput(data);
  for (const limits of LIMITS) {
    const small = shrink(redacted, limits) as Record<string, unknown>;
    if (JSON.stringify(small).length <= MAX_SAMPLE_LENGTH) {
      return { receivedAt: receivedAt.toISOString(), data: small };
    }
  }
  return { receivedAt: receivedAt.toISOString(), data: {} };
};

export const readSample = (value: unknown): TriggerSample | null => {
  if (!value || typeof value !== "object") return null;
  const { receivedAt, data } = value as Record<string, unknown>;
  return typeof receivedAt === "string" &&
    data &&
    typeof data === "object" &&
    !Array.isArray(data)
    ? { receivedAt, data: data as Record<string, unknown> }
    : null;
};

export type SampleField = { token: string; example: string };

const PLAIN_KEY = /^[\p{L}\p{N}_$-]+$/u;

const toSegment = (part: string) => (/^\d/.test(part) ? `[${part}]` : part);

const toToken = (parts: string[]) => {
  const last = parts[parts.length - 1];
  const parent = parts.slice(0, -1);
  if (!parent.every((part) => PLAIN_KEY.test(part))) return null;
  if (PLAIN_KEY.test(last)) return `{{${parts.map(toSegment).join(".")}}}`;
  return /["{}\\]/.test(last)
    ? null
    : `{{lookup ${parent.map(toSegment).join(".")} "${last}"}}`;
};

const toExample = (value: unknown) => {
  if (value === null || value === "") return "empty";
  return typeof value === "string" ? value : JSON.stringify(value);
};

export const getSampleFields = (
  root: string,
  value: unknown,
): SampleField[] => {
  const fields: SampleField[] = [];

  const visit = (parts: string[], current: unknown) => {
    if (fields.length >= MAX_FIELDS) return;
    if (current && typeof current === "object") {
      for (const [key, child] of Object.entries(current)) {
        if (key) visit([...parts, key], child);
      }
      return;
    }
    const token = current === undefined ? null : toToken(parts);
    if (token) fields.push({ token, example: toExample(current) });
  };

  visit(root.split("."), value);
  return fields;
};
