import { createHash } from "node:crypto";
import { createId } from "@paralleldrive/cuid2";

export const MAX_WEBHOOK_BYTES = 256 * 1024;
export const WEBHOOK_KEY_PARAM = "m9m_key";
export const WEBHOOK_TEST_PARAM = "m9m_test";

const MAX_DEPTH = 64;
const MAX_HEADERS = 40;
const MAX_HEADER_LENGTH = 1_000;
const STANDARD_HEADERS = new Set([
  "accept",
  "accept-language",
  "content-type",
  "origin",
  "user-agent",
]);
const PRIVATE_HEADER =
  /auth|cookie|token|secret|key|sig|hash|hmac|digest|pass|session|credential|jwt|csrf|xsrf|forwarded|real-ip|client-ip|middleware|vercel|envoy|amzn-trace|m9m-hops/;

export class WebhookBodyError extends Error {}

export const isTooDeep = (value: unknown) => {
  let level: unknown[] = [value];
  for (let depth = 0; level.length > 0; depth++) {
    if (depth > MAX_DEPTH) return true;
    level = level.flatMap((item) =>
      item && typeof item === "object" ? Object.values(item) : [],
    );
  }
  return false;
};

const parseJson = (text: string): unknown => {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new WebhookBodyError(
      "The body isn't valid JSON. Check quotes, commas and brackets.",
    );
  }
  if (isTooDeep(value)) {
    throw new WebhookBodyError("The JSON body is nested too deeply.");
  }
  return value;
};

const looksLikeJson = (text: string) => /^\s*[[{]/.test(text);

const collectPairs = (pairs: Iterable<[string, unknown]>) => {
  const values = new Map<string, unknown[]>();
  for (const [name, value] of pairs) {
    const previous = values.get(name);
    if (previous) previous.push(value);
    else values.set(name, [value]);
  }
  return Object.fromEntries(
    [...values].map(([name, all]) => [name, all.length > 1 ? all : all[0]]),
  );
};

const parseMultipart = async (bytes: Uint8Array, contentType: string) => {
  try {
    const form = await new Response(new Uint8Array(bytes), {
      headers: { "content-type": contentType },
    }).formData();
    return collectPairs(
      [...form].map(([name, value]): [string, unknown] => [
        name,
        typeof value === "string"
          ? value
          : { fileName: value.name, type: value.type, size: value.size },
      ]),
    );
  } catch {
    throw new WebhookBodyError("The form data can't be read.");
  }
};

export const parseWebhookBody = async (
  bytes: Uint8Array,
  contentTypeHeader: string | null,
): Promise<unknown> => {
  if (bytes.byteLength === 0) return "";
  const contentType = contentTypeHeader ?? "";
  if (/^multipart\/form-data/i.test(contentType)) {
    return parseMultipart(bytes, contentType);
  }

  const text = new TextDecoder().decode(bytes);
  if (/[/+]json\b/i.test(contentType)) return parseJson(text);

  const isForm = /^application\/x-www-form-urlencoded/i.test(contentType);
  if ((isForm || !contentType) && looksLikeJson(text)) {
    try {
      return parseJson(text);
    } catch (error) {
      if (!isForm) return text;
      if (!text.includes("=")) throw error;
    }
  }
  return isForm ? collectPairs(new URLSearchParams(text)) : text;
};

const PREVIEW_AGENT =
  /slackbot-linkexpanding|slack-imgproxy|telegrambot|discordbot|twitterbot|facebookexternalhit|facebot|linkedinbot|whatsapp|skypeuripreview|googlebot|bingbot|applebot|redditbot|pinterestbot|iframely|embedly/i;

export const isLinkPreview = (method: string, headers: Headers) =>
  method === "GET" &&
  (["sec-purpose", "purpose", "x-purpose", "x-moz"].some((name) =>
    /prefetch|preview/i.test(headers.get(name) ?? ""),
  ) ||
    PREVIEW_AGENT.test(headers.get("user-agent") ?? ""));

export const getSafeHeaders = (headers: Headers) =>
  Object.fromEntries(
    [...headers]
      .filter(
        ([name]) =>
          !PRIVATE_HEADER.test(name) &&
          (STANDARD_HEADERS.has(name) || name.startsWith("x-")),
      )
      .slice(0, MAX_HEADERS)
      .map(([name, value]) => [name, value.slice(0, MAX_HEADER_LENGTH)]),
  );

export const getQuery = (params: URLSearchParams) =>
  collectPairs(
    [...params].filter(
      ([name]) => name !== WEBHOOK_KEY_PARAM && name !== WEBHOOK_TEST_PARAM,
    ),
  );

export const buildWebhookData = (request: {
  method: string;
  query: Record<string, unknown>;
  headers: Record<string, string>;
  body: unknown;
}) => ({ webhook: request });

export const getWebhookEventId = (
  workflowId: string,
  nodeId: string,
  idempotencyKey: string | null,
) =>
  idempotencyKey
    ? `webhook-${createHash("sha256")
        .update(JSON.stringify([workflowId, nodeId, idempotencyKey]))
        .digest("hex")}`
    : `webhook-${createId()}`;
