import { NonRetriableError } from "inngest";
import { readNodeSecret } from "@/features/credentials/lib/node-secret";
import { readSavedHeaderName, SAVED_HEADER_VALUE } from "./saved-header";

const HIDDEN = "[redacted]";

export type SavedHeader = { name: string; value: string };

const refuse = (message: string, cause?: unknown) =>
  new NonRetriableError(`HTTP Request step: ${message}`, { cause });

export const readSavedHeader = (
  data: Record<string, unknown>,
): SavedHeader | null => {
  const name = readSavedHeaderName(data);
  if (!name) return null;

  const stored = data[SAVED_HEADER_VALUE];
  if (typeof stored !== "string" || !stored) {
    throw refuse(
      `The saved ${name} key is missing. Open the step and add it again.`,
    );
  }
  try {
    return { name, value: readNodeSecret(stored) };
  } catch (error) {
    throw refuse(
      `The saved ${name} key can't be read any more. Open the step and add it again.`,
      error,
    );
  }
};

const getForms = ({ value }: SavedHeader) => {
  const withoutScheme = value.replace(/^[A-Za-z]+\s+/, "");
  const forms = [value, withoutScheme].flatMap((form) => [
    form,
    encodeURIComponent(form),
  ]);
  return [...new Set(forms)]
    .filter((form) => form.length >= 4)
    .sort((a, b) => b.length - a.length);
};

export const createSecretHider = (header: SavedHeader | null) => {
  const forms = header ? getForms(header) : [];

  const hideText = (text: string) =>
    forms.reduce((result, form) => result.replaceAll(form, HIDDEN), text);

  const hide = (value: unknown): unknown => {
    if (typeof value === "string") return hideText(value);
    if (typeof value === "number") {
      return forms.includes(String(value)) ? HIDDEN : value;
    }
    if (Array.isArray(value)) return value.map(hide);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [hideText(key), hide(child)]),
    );
  };

  const hideInError = (error: unknown) => {
    if (error instanceof Error) {
      error.message = hideText(error.message);
      if (error.stack) error.stack = hideText(error.stack);
    }
    return error;
  };

  return {
    hide: <T>(value: T): T => (header ? (hide(value) as T) : value),
    hideInError: (error: unknown) => (header ? hideInError(error) : error),
  };
};
