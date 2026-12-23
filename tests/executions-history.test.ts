import assert from "node:assert/strict";
import test from "node:test";
import {
  formatExecutionDuration,
  formatExecutionStatus,
} from "../src/features/executions/lib/format-execution";
import { redactExecutionOutput } from "../src/features/executions/lib/redact-execution-output";
import { ExecutionStatus } from "../src/generated/prisma/enums";

test("formats execution statuses for the history UI", () => {
  assert.equal(formatExecutionStatus(ExecutionStatus.RUNNING), "Running");
  assert.equal(formatExecutionStatus(ExecutionStatus.SUCCESS), "Success");
  assert.equal(formatExecutionStatus(ExecutionStatus.FAILED), "Failed");
});

test("formats execution durations", () => {
  const startedAt = new Date("2026-09-04T10:00:00.000Z");

  assert.equal(formatExecutionDuration(startedAt, null), null);
  assert.equal(
    formatExecutionDuration(startedAt, new Date("2026-09-04T10:00:00.240Z")),
    "240ms",
  );
  assert.equal(
    formatExecutionDuration(startedAt, new Date("2026-09-04T10:00:04.200Z")),
    "4.2s",
  );
  assert.equal(
    formatExecutionDuration(startedAt, new Date("2026-09-04T10:01:05.000Z")),
    "1m 5s",
  );
});

test("redacts secrets from execution output", () => {
  assert.deepEqual(
    redactExecutionOutput({
      summary: {
        text: "ok",
        apiKey: "sk-secret",
        webhookUrl: "https://hooks.slack.com/services/T1/B1/abc",
      },
      nested: [{ token: "abc", value: 1 }],
    }),
    {
      summary: {
        text: "ok",
        apiKey: "[redacted]",
        webhookUrl: "[redacted]",
      },
      nested: [{ token: "[redacted]", value: 1 }],
    },
  );
});

test("redacts access_token-style keys from node test output", () => {
  assert.deepEqual(
    redactExecutionOutput({
      http: {
        httpResponse: {
          data: { access_token: "leak", summary: "ok" },
        },
        apiKey: "sk-live",
      },
    }),
    {
      http: {
        httpResponse: {
          data: { access_token: "[redacted]", summary: "ok" },
        },
        apiKey: "[redacted]",
      },
    },
  );
});

test("ignores prototype pollution keys while redacting output", () => {
  const output = redactExecutionOutput({
    safe: true,
    constructor: { polluted: true },
  }) as Record<string, unknown>;

  assert.equal(output.safe, true);
  assert.equal(Object.hasOwn(output, "constructor"), false);
});

test("redacts credentials inside text but keeps harmless values", () => {
  assert.deepEqual(
    redactExecutionOutput({
      log: "used Bearer abcdef123456 and https://hooks.slack.com/services/T/B/x ok",
      nextPageToken: "page-2",
      hasPassword: true,
      set_cookie: "sid=1",
      prompt_tokens: 12,
      stripe: { raw: { client_secret: "pi_1_secret_2", amount: 5 } },
    }),
    {
      log: "used [redacted] and [redacted] ok",
      nextPageToken: "page-2",
      hasPassword: true,
      set_cookie: "[redacted]",
      prompt_tokens: 12,
      stripe: { raw: { client_secret: "[redacted]", amount: 5 } },
    },
  );
});

test("formats rounding edges and long runs", () => {
  const after = (milliseconds: number) =>
    formatExecutionDuration(new Date(0), new Date(milliseconds));
  assert.equal(after(59_600), "1m 0s");
  assert.equal(after(119_700), "2m 0s");
  assert.equal(after(11_114_000), "3h 5m");
  assert.equal(after(9_960), "10s");
});
