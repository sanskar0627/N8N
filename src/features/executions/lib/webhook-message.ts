import { NonRetriableError } from "inngest";
import { readErrorMessage } from "@/features/executions/lib/limited-response";
import { redactSecretsInText } from "@/features/executions/lib/redact-execution-output";

const MAX_ATTEMPTS = 3;
const MAX_RETRY_WAIT_MS = 10_000;

export const truncateText = (text: string, maxLength: number) =>
  text.length <= maxLength
    ? text
    : `${text.slice(0, maxLength - 1).replace(/[\uD800-\uDBFF]$/, "")}…`;

export const wait = (milliseconds: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, milliseconds);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });

const describeFailure = (status: number, detail: string) => {
  const reason = detail ? ` (${detail})` : "";
  if ([401, 403, 404, 410].includes(status)) {
    return `The webhook no longer exists or was disabled. Create a new one and update the credential${reason}`;
  }
  if (status === 429) {
    return `Too many messages were sent to this webhook. Try again later${reason}`;
  }
  return `The message was rejected with status ${status}${reason}`;
};

export const postWebhookMessage = async (
  webhookUrl: string,
  payload: unknown,
  { label, signal }: { label: string; signal?: AbortSignal },
) => {
  for (let attempt = 1; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        redirect: "manual",
        signal,
      });
    } catch (error) {
      throw new NonRetriableError(`${label}: Could not reach the webhook`, {
        cause: error,
      });
    }

    if (response.ok) {
      await response.body?.cancel();
      return;
    }

    const retryAfterMs = Number(response.headers.get("retry-after")) * 1_000;
    const detail = redactSecretsInText(await readErrorMessage(response));
    if (
      response.status === 429 &&
      attempt < MAX_ATTEMPTS &&
      retryAfterMs > 0 &&
      retryAfterMs <= MAX_RETRY_WAIT_MS
    ) {
      await wait(retryAfterMs, signal);
      continue;
    }

    throw new NonRetriableError(
      `${label}: ${describeFailure(response.status, detail)}`,
    );
  }
};
