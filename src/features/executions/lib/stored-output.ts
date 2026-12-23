import { redactExecutionOutput } from "@/features/executions/lib/redact-execution-output";
import type { WorkflowContext } from "@/features/executions/types";

const MAX_STORED_BYTES = 2 * 1_048_576;

const toMegabytes = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} MB`;

const serialize = (value: unknown) =>
  JSON.stringify(value, (_key, child) =>
    typeof child === "string"
      ? child.replaceAll("\u0000", "").toWellFormed()
      : child,
  ) ?? "null";

export const toStoredOutput = (
  context: WorkflowContext,
  warnings: string[] = [],
  skipped: string[] = [],
  failed: Record<string, string> = {},
): Record<string, unknown> => {
  const redacted = redactExecutionOutput(context) as Record<string, unknown>;
  const entries = Object.entries(redacted).map(([key, value]) => {
    const json = serialize(value);
    return { key, json, bytes: Buffer.byteLength(json) };
  });

  let total = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  for (const entry of [...entries].sort((a, b) => b.bytes - a.bytes)) {
    if (total <= MAX_STORED_BYTES) {
      break;
    }
    total -= entry.bytes;
    entry.json = JSON.stringify(
      `[${toMegabytes(entry.bytes)} of output not saved]`,
    );
  }

  return {
    ...Object.fromEntries(
      entries.map(({ key, json }) => [key.toWellFormed(), JSON.parse(json)]),
    ),
    ...(warnings.length > 0 ? { _warnings: warnings } : {}),
    ...(skipped.length > 0 ? { _skipped: skipped } : {}),
    ...(Object.keys(failed).length > 0 ? { _failed: failed } : {}),
  };
};
