import type { WorkflowContext } from "@/features/executions/types";

const escapeSlackText = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const escapeSlackValues = <T>(value: T): T => {
  if (typeof value === "string") {
    return escapeSlackText(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map(escapeSlackValues) as T;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as WorkflowContext).map(([key, child]) => [
        key,
        escapeSlackValues(child),
      ]),
    ) as T;
  }
  return value;
};

export const buildSlackWebhookPayload = (content: string, text = content) => ({
  text,
  content,
});
