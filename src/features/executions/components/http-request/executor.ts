import { NonRetriableError } from "inngest";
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
} from "@/features/executions/lib/safe-http-url";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { resolveTemplate } from "@/features/executions/lib/template";
import type { NodeExecutor } from "@/features/executions/types";

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type HttpMethod = (typeof HTTP_METHODS)[number];

type HttpRequestData = {
  variableName?: string;
  endpoint?: string;
  method?: HttpMethod;
  body?: string;
  headers?: Array<{ key: string; value: string }>;
};

type OutgoingRequest = {
  target: SafeHttpTarget;
  method: HttpMethod;
  headers: Headers;
  body?: string;
};

const LABEL = "HTTP Request node";
const MAX_REDIRECTS = 5;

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
): Promise<OutgoingRequest> => {
  if (!data.endpoint) {
    throw fail("No endpoint configured.");
  }
  if (!data.method) {
    throw fail("No method configured.");
  }
  if (!HTTP_METHODS.includes(data.method)) {
    throw fail(`Method "${data.method}" is not supported.`);
  }

  const headers = resolveHeaders(data.headers, context);
  const body = ["POST", "PUT", "PATCH"].includes(data.method)
    ? resolveBody(data.body, headers, context)
    : undefined;
  const target = await assertSafeHttpUrl(
    resolveTemplate(data.endpoint, context, "endpoint").trim(),
  );
  return { target, method: data.method, headers, body };
};

const send = async (
  { target, method, headers, body }: OutgoingRequest,
  signal?: AbortSignal,
): Promise<PinnedResponse> => {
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
    const code = (error as NodeJS.ErrnoException).code ?? "";
    throw fail(
      CONNECTION_ERRORS[code] ??
        `The request failed${code ? ` (${code})` : ""}.`,
      error,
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
  return { target, method: "GET", headers };
};

export const httpRequestExecutor: NodeExecutor<HttpRequestData> = async ({
  data,
  nodeId,
  context,
  step,
  signal,
}) =>
  await step.run(nodeStepId("http-request", nodeId), async () => {
    const { variableName } = data;
    if (!variableName) {
      throw fail("No variable name configured.");
    }

    let request = await buildRequest(data, context);
    let response = await send(request, signal);

    for (let hop = 1; ; hop++) {
      const location = response.headers.get("location");
      if (![301, 302, 303, 307, 308].includes(response.status) || !location) {
        break;
      }

      await response.body?.cancel();
      if (hop > MAX_REDIRECTS) {
        throw fail("Too many redirects.");
      }
      request = await followRedirect(request, response.status, location);
      response = await send(request, signal);
    }

    if (response.status < 200 || response.status > 299) {
      const reason = await readErrorMessage(response);
      throw fail(
        `Request failed with status ${response.status}${reason ? `: ${reason}` : ""}`,
      );
    }

    return {
      ...context,
      [variableName]: {
        status: response.status,
        statusText: response.statusText,
        httpResponse: {
          data: await readLimitedResponseBody(response),
        },
      },
    };
  });
