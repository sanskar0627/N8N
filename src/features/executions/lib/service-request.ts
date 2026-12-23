import { NonRetriableError } from "inngest";
import { readLimitedBytes } from "@/features/executions/lib/limited-response";
import { asRecord } from "@/features/executions/lib/record";
import { wait } from "@/features/executions/lib/webhook-message";

const MAX_ATTEMPTS = 3;
const MAX_RETRY_WAIT_MS = 10_000;
const REPEAT_WAIT_MS = 500;
const MAX_RESPONSE_BYTES = 2 * 1_048_576;

export type ServiceResponse = {
  ok: boolean;
  status: number;
  body: Record<string, unknown>;
};

type ServiceRequest = {
  label: string;
  service: string;
  url: string;
  headers?: Record<string, string>;
  payload: unknown;
  signal?: AbortSignal;
  isRepeatable?: (response: ServiceResponse | null) => boolean;
};

const readJson = async (response: Response) => {
  const { bytes } = await readLimitedBytes(response.body, MAX_RESPONSE_BYTES);
  try {
    return asRecord(JSON.parse(bytes.toString("utf8")));
  } catch {
    return {};
  }
};

const getRetryAfterMs = (response: Response, body: Record<string, unknown>) =>
  Number(
    asRecord(body.parameters).retry_after ??
      response.headers.get("retry-after") ??
      0,
  ) * 1_000;

export const postToService = async ({
  label,
  service,
  url,
  headers,
  payload,
  signal,
  isRepeatable = () => false,
}: ServiceRequest): Promise<ServiceResponse> => {
  for (let attempt = 1; ; attempt++) {
    const canTryAgain = attempt < MAX_ATTEMPTS && !signal?.aborted;
    let response: Response;
    let body: Record<string, unknown>;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(payload),
        redirect: "manual",
        signal,
      });
      body = await readJson(response);
    } catch {
      if (canTryAgain && isRepeatable(null)) {
        await wait(REPEAT_WAIT_MS * attempt, signal);
        continue;
      }
      throw new NonRetriableError(
        `${label}: Could not reach ${service}. Try again in a moment.`,
      );
    }

    const result = { ok: response.ok, status: response.status, body };
    const retryAfterMs = getRetryAfterMs(response, body);
    if (
      response.status === 429 &&
      canTryAgain &&
      retryAfterMs > 0 &&
      retryAfterMs <= MAX_RETRY_WAIT_MS
    ) {
      await wait(retryAfterMs, signal);
      continue;
    }
    if (canTryAgain && isRepeatable(result)) {
      await wait(REPEAT_WAIT_MS * attempt, signal);
      continue;
    }
    return result;
  }
};
