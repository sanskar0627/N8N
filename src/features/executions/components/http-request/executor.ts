import { NonRetriableError } from "inngest";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import {
  readErrorMessage,
  readLimitedResponseBody,
} from "@/features/executions/lib/limited-response";
import {
  type PinnedResponse,
  pinnedRequest,
} from "@/features/executions/lib/pinned-fetch";
import {
  assertSafeHttpUrl,
  type SafeHttpTarget,
  sanitizeHttpHeaders,
  UnknownHostError,
} from "@/features/executions/lib/safe-http-url";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { withoutStepPrefix } from "@/features/executions/lib/step-summary";
import { resolveTemplate } from "@/features/executions/lib/template";
import type { NodeExecutor } from "@/features/executions/types";
import { markWorkflowCall } from "@/features/triggers/lib/loop-guard";
import {
  createSecretHider,
  readSavedHeader,
  type SavedHeader,
} from "./apply-saved-header";
import { isTimeoutSeconds } from "./timeout";

const STATUS_MEANINGS: Record<number, string> = {
  401: "sign-in or an API key is needed",
  403: "access was refused",
  404: "nothing was found at this address",
  429: "too many requests, try again later",
};

const explainStatus = (status: number) => {
  const meaning =
    STATUS_MEANINGS[status] ??
    (status >= 500 ? "the service is having problems" : "");
  return meaning ? ` (${meaning})` : "";
};

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type HttpMethod = (typeof HTTP_METHODS)[number];

type HttpRequestData = {
  variableName?: string;
  endpoint?: string;
  method?: HttpMethod;
  body?: string;
  headers?: Array<{ key: string; value: string }>;
  keepGoing?: boolean;
  timeoutSeconds?: number;
} & Record<string, unknown>;

type OutgoingRequest = {
  target: SafeHttpTarget;
  method: HttpMethod;
  headers: Headers;
  body?: string;
  secretName?: string;
};

const LABEL = "HTTP Request step";
const MAX_REDIRECTS = 5;
const KEEP_GOING_TIMEOUT_MS = 45_000;
const TOO_SLOW = "The server took too long to answer.";

const CROSS_ORIGIN_HEADERS = new Set([
  "accept",
  "accept-language",
  "content-type",
  "user-agent",
]);

const CONNECTION_ERRORS: Record<string, string> = {
  ECONNREFUSED: "The server refused the connection.",
  ECONNRESET: "The server closed the connection before responding.",
  EHOSTUNREACH: "The server could not be reached.",
  ENETUNREACH: "The server could not be reached.",
  ETIMEDOUT: "The server took too long to accept the connection.",
  CERT_HAS_EXPIRED: "The server's TLS certificate has expired.",
  DEPTH_ZERO_SELF_SIGNED_CERT: "The server uses a self-signed certificate.",
  ERR_TLS_CERT_ALTNAME_INVALID:
    "The server's TLS certificate is for a different host.",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE:
    "The server's TLS certificate could not be verified.",
};

const fail = (message: string, cause?: unknown) =>
  new NonRetriableError(`${LABEL}: ${message}`, { cause });

class FailedRequest extends NonRetriableError {
  status: number | null = null;
}

const failRequest = (
  message: string,
  { status = null, cause }: { status?: number | null; cause?: unknown } = {},
) =>
  Object.assign(new FailedRequest(`${LABEL}: ${message}`, { cause }), {
    status,
  });

const resolveHeaders = (
  headers: HttpRequestData["headers"],
  context: Record<string, unknown>,
) => {
  const values: Record<string, string> = {};
  for (const { key, value } of headers ?? []) {
    if (key) {
      values[key.trim()] = resolveTemplate(value, context, `header "${key}"`);
    }
  }

  const resolved = new Headers();
  for (const [key, value] of Object.entries(sanitizeHttpHeaders(values))) {
    try {
      resolved.set(key, value);
    } catch (error) {
      throw fail(
        `Header "${key}" contains characters that are not allowed.`,
        error,
      );
    }
  }
  return resolved;
};

const resolveBody = (
  template: string | undefined,
  headers: Headers,
  context: Record<string, unknown>,
) => {
  if (!headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const body = resolveTemplate(template || "{}", context, "request body");
  if (!/[/+]json\b/i.test(headers.get("content-type") ?? "")) {
    return template ? body : "";
  }

  try {
    JSON.parse(body);
    return body;
  } catch (error) {
    throw fail(
      template?.includes("{{")
        ? "Body must resolve to valid JSON. Insert text and objects with {{json name}}, without quotes around it."
        : "Body must be valid JSON.",
      error,
    );
  }
};

const buildRequest = async (
  data: HttpRequestData,
  context: Record<string, unknown>,
  savedHeader: SavedHeader | null,
): Promise<OutgoingRequest> => {
  if (!data.endpoint) {
    throw fail("Add a URL.");
  }
  if (!data.method) {
    throw fail("Choose a method.");
  }
  if (!HTTP_METHODS.includes(data.method)) {
    throw fail(`Method "${data.method}" is not supported.`);
  }

  const headers = resolveHeaders(data.headers, context);
  if (savedHeader) headers.set(savedHeader.name, savedHeader.value);
  const body = ["POST", "PUT", "PATCH"].includes(data.method)
    ? resolveBody(data.body, headers, context)
    : undefined;
  const target = await assertSafeHttpUrl(
    resolveTemplate(data.endpoint, context, "endpoint").trim(),
  );
  return {
    target,
    method: data.method,
    headers,
    body,
    secretName: savedHeader?.name,
  };
};

const send = async (
  { target, method, headers, body }: OutgoingRequest,
  signal?: AbortSignal,
  hops?: number,
): Promise<PinnedResponse> => {
  markWorkflowCall(target.url, headers, hops);
  const attempt = () =>
    pinnedRequest(target.url, target.addresses, {
      method,
      headers,
      body,
      signal,
    });

  try {
    try {
      return await attempt();
    } catch (error) {
      if (method !== "GET" || signal?.aborted) {
        throw error;
      }
      return await attempt();
    }
  } catch (error) {
    if (signal?.aborted) {
      throw failRequest(TOO_SLOW, { cause: error });
    }
    const code = (error as NodeJS.ErrnoException).code ?? "";
    throw failRequest(
      CONNECTION_ERRORS[code] ??
        `The request failed${code ? ` (${code})` : ""}.`,
      { cause: error },
    );
  }
};

const followRedirect = async (
  request: OutgoingRequest,
  status: number,
  location: string,
): Promise<OutgoingRequest> => {
  const { url } = request.target;
  let next: URL;
  try {
    next = new URL(location, url);
  } catch (error) {
    throw fail("The server redirected to an invalid URL.", error);
  }

  const target = await assertSafeHttpUrl(next.toString());
  const headers = new Headers(request.headers);
  if (target.url.origin !== url.origin) {
    if (request.secretName) headers.delete(request.secretName);
    for (const name of [...headers.keys()]) {
      if (!CROSS_ORIGIN_HEADERS.has(name)) {
        headers.delete(name);
      }
    }
  }

  const becomesGet =
    status === 303 || (status <= 302 && request.method === "POST");
  if (!becomesGet) {
    return { ...request, target, headers };
  }

  headers.delete("content-type");
  return {
    target,
    method: "GET",
    headers,
    secretName: request.secretName,
  };
};

const readBody = async (response: PinnedResponse, signal?: AbortSignal) => {
  try {
    return await readLimitedResponseBody(response);
  } catch (error) {
    const { status } = response;
    if (signal?.aborted) throw failRequest(TOO_SLOW, { status, cause: error });
    throw failRequest(
      error instanceof NonRetriableError
        ? withoutStepPrefix(error.message)
        : "The answer broke off before it was complete.",
      { status, cause: error },
    );
  }
};

const request = async (
  data: HttpRequestData,
  context: Record<string, unknown>,
  signal?: AbortSignal,
  hops?: number,
  savedHeader: SavedHeader | null = null,
) => {
  let outgoing = await buildRequest(data, context, savedHeader);
  let response = await send(outgoing, signal, hops);

  for (let hop = 1; ; hop++) {
    const location = response.headers.get("location");
    if (![301, 302, 303, 307, 308].includes(response.status) || !location) {
      break;
    }

    await response.body?.cancel();
    if (hop > MAX_REDIRECTS) {
      throw failRequest("Too many redirects.", { status: response.status });
    }
    outgoing = await followRedirect(outgoing, response.status, location);
    response = await send(outgoing, signal, hops);
  }

  const { status, statusText } = response;
  if (status < 200 || status > 299) {
    const reason = await readErrorMessage(response);
    throw failRequest(
      `Request failed with status ${status}${explainStatus(status)}${reason ? `: ${reason}` : ""}`,
      { status },
    );
  }

  return {
    ok: true,
    status,
    statusText,
    error: "",
    httpResponse: { data: await readBody(response, signal) },
  };
};

const withTimeLimit = (
  { timeoutSeconds, keepGoing }: HttpRequestData,
  signal?: AbortSignal,
) => {
  if (!isTimeoutSeconds(timeoutSeconds) && keepGoing !== true) return signal;
  const timeout = AbortSignal.timeout(
    isTimeoutSeconds(timeoutSeconds)
      ? timeoutSeconds * 1_000
      : KEEP_GOING_TIMEOUT_MS,
  );
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
};

const requestOrFailure = async (
  data: HttpRequestData,
  context: Record<string, unknown>,
  signal?: AbortSignal,
  hops?: number,
  savedHeader: SavedHeader | null = null,
) => {
  try {
    return await request(
      data,
      context,
      withTimeLimit(data, signal),
      hops,
      savedHeader,
    );
  } catch (error) {
    const isFailedRequest =
      error instanceof FailedRequest || error instanceof UnknownHostError;
    if (!isFailedRequest || signal?.aborted) throw error;
    return {
      ok: false,
      status: error instanceof FailedRequest ? error.status : null,
      statusText: "",
      error: withoutStepPrefix(toUserErrorMessage(error)),
      httpResponse: { data: null },
    };
  }
};

export const httpRequestExecutor: NodeExecutor<HttpRequestData> = async ({
  data,
  nodeId,
  context,
  step,
  signal,
  hops,
}) =>
  await step.run(nodeStepId("http-request", nodeId), async () => {
    const { variableName } = data;
    if (!variableName) {
      throw fail("Add a variable name.");
    }

    const savedHeader = readSavedHeader(data);
    const { hide, hideInError } = createSecretHider(savedHeader);
    try {
      const answer =
        data.keepGoing === true
          ? requestOrFailure(data, context, signal, hops, savedHeader)
          : request(
              data,
              context,
              withTimeLimit(data, signal),
              hops,
              savedHeader,
            );
      return { ...context, [variableName]: hide(await answer) };
    } catch (error) {
      throw hideInError(error);
    }
  });
