import { z } from "zod";

export const SAVED_HEADER_NAME = "savedHeaderName";
export const SAVED_HEADER_VALUE = "savedHeaderValue";
export const DEFAULT_SAVED_HEADER = "Authorization";

const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,100}$/;
const RESERVED_NAMES = new Set([
  "accept-encoding",
  "connection",
  "content-length",
  "content-type",
  "host",
  "keep-alive",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "x-m9m-hops",
]);
const HEADER_VALUE = /^[\t\x20-\x7e\x80-\xff]+$/;
const BEARER = /^bearer\s+/i;
const MIN_VALUE = 4;
const MAX_VALUE = 8_000;

export type SavedHeaderKind = "bearer" | "header";

export const getSavedHeaderNameProblem = (name: string): string | null => {
  if (!name) return "Add the header's name";
  if (!HEADER_NAME.test(name)) {
    return "Header names can't contain spaces or symbols like : and ,";
  }
  return RESERVED_NAMES.has(name.toLowerCase())
    ? "This header is filled in for you. Choose another name"
    : null;
};

export const getSavedHeaderValueProblem = (value: string): string | null => {
  if (!value) return "Paste the key or token";
  if (value.includes("{{")) {
    return "Paste the value itself. Data from other steps goes under Headers";
  }
  if (value.length < MIN_VALUE) return "This is too short to be a key";
  if (value.length > MAX_VALUE) return "This is too long for a header";
  return HEADER_VALUE.test(value)
    ? null
    : "This contains a character that can't be sent. Copy the key again";
};

const cleanValue = (kind: SavedHeaderKind, value: string) =>
  kind === "bearer" ? value.trim().replace(BEARER, "") : value.trim();

export const savedHeaderInputSchema = z
  .object({
    kind: z.enum(["bearer", "header"]),
    name: z.string().trim().max(200),
    value: z.string().max(20_000),
  })
  .transform(({ kind, name, value }) => ({
    kind,
    name: kind === "bearer" ? DEFAULT_SAVED_HEADER : name,
    value: cleanValue(kind, value),
  }))
  .superRefine(({ name, value }, ctx) => {
    const problems = {
      name: getSavedHeaderNameProblem(name),
      value: getSavedHeaderValueProblem(value),
    };
    for (const [field, message] of Object.entries(problems)) {
      if (message) ctx.addIssue({ code: "custom", path: [field], message });
    }
  });

export type SavedHeaderInput = z.input<typeof savedHeaderInputSchema>;

export const toHeaderValue = (kind: SavedHeaderKind, value: string) =>
  kind === "bearer" ? `Bearer ${value}` : value;

export const readSavedHeaderName = (
  data: Record<string, unknown> | undefined,
): string => {
  const name = data?.[SAVED_HEADER_NAME];
  return typeof name === "string" && getSavedHeaderNameProblem(name) === null
    ? name
    : "";
};

export const keepSavedHeaderName = (
  data: Record<string, unknown>,
  stored: Record<string, unknown> | null,
) => {
  const name = readSavedHeaderName(stored ?? data);
  delete data[SAVED_HEADER_NAME];
  if (name) data[SAVED_HEADER_NAME] = name;
};
