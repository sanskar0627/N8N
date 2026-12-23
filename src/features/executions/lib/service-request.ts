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
  json: unknown;
};

type ServiceRequest = {
  method?: "GET" | "POST";
  label: string;
  service: string;
  url: string;
  headers?: Record<string, string>;
  payload?: unknown;
  signal?: AbortSignal;
  isRepeatable?: (response: ServiceResponse | null) => boolean;
  describeNoAnswer?: (error: unknown) => string;
};

const readJson = async (response: Response) => {
  const { bytes } = await readLimitedBytes(response.body, MAX_RESPONSE_BYTES);
  try {
    return JSON.parse(bytes.toString("utf8")) as unknown;
  } catch {
    return null;
  }
};

const getRetryAfterMs = (response: Response, body: Record<string, unknown>) =>
  Number(
    asRecord(body.parameters).retry_after ??
      response.headers.get("retry-after") ??
      0,
  ) * 1_000;

export const callService = async ({
  method = "POST",
  label,
  service,
  url,
  headers,
  payload,
  signal,
  isRepeatable = () => false,
  describeNoAnswer = () => `Could not reach ${service}. Try again in a moment.`,
}: ServiceRequest): Promise<ServiceResponse> => {
  for (let attempt = 1; ; attempt++) {
    const canTryAgain = attempt < MAX_ATTEMPTS && !signal?.aborted;
    let response: Response;
    let json: unknown;
    try {
      response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", ...headers },
        ...(method === "POST" ? { body: JSON.stringify(payload) } : {}),
        redirect: "manual",
        signal,
      });
      json = await readJson(response);
    } catch (error) {
      if (canTryAgain && isRepeatable(null)) {
        await wait(REPEAT_WAIT_MS * attempt, signal);
        continue;
      }
      throw new NonRetriableError(`${label}: ${describeNoAnswer(error)}`);
    }

    const body = asRecord(json);
    const result = { ok: response.ok, status: response.status, body, json };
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

export const postToService = (request: Omit<ServiceRequest, "method">) =>
  callService({ ...request, method: "POST" });

export const getFromService = (
  request: Omit<ServiceRequest, "method" | "payload" | "isRepeatable">,
) =>
  callService({
    ...request,
    method: "GET",
    isRepeatable: (response) => response === null || response.status >= 500,
  });

const CREATE_TIMEOUT_MS = 45_000;

const NEVER_SENT_CODES = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "UND_ERR_CONNECT_TIMEOUT",
]);

const wasNeverSent = (error: unknown) =>
  error instanceof Error &&
  NEVER_SENT_CODES.has(String(asRecord(error.cause).code));

export const createInService = async ({
  thing,
  whereToLook,
  signal,
  ...request
}: Omit<ServiceRequest, "method" | "isRepeatable" | "describeNoAnswer"> & {
  thing: string;
  whereToLook: string;
}): Promise<ServiceResponse> => {
  const { label, service } = request;
  const unconfirmed = `${service} did not confirm that the ${thing} was created. It may be there already, so check ${whereToLook} before you run this again.`;
  const timeout = AbortSignal.timeout(CREATE_TIMEOUT_MS);

  const response = await postToService({
    ...request,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    describeNoAnswer: (error) =>
      wasNeverSent(error)
        ? `Could not reach ${service}, so nothing was created. Try again in a moment.`
        : unconfirmed,
  });
  if (response.status >= 500) {
    throw new NonRetriableError(`${label}: ${unconfirmed}`);
  }
  return response;
};
