import { NonRetriableError } from "inngest";

export const MAX_HTTP_RESPONSE_BYTES = 1_048_576;

const MAX_ERROR_BODY_BYTES = 16_384;

type ReadableResponse = {
  status: number;
  headers: Headers;
  body: ReadableStream<Uint8Array> | null;
};

export const readLimitedBytes = async (
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<{ bytes: Buffer; exceeded: boolean }> => {
  if (!body) {
    return { bytes: Buffer.alloc(0), exceeded: false };
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  let exceeded = false;

  try {
    while (!exceeded) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      chunks.push(value);
      received += value.byteLength;
      exceeded = received > maxBytes;
    }
    if (exceeded) {
      await reader.cancel().catch(() => {});
    }
  } finally {
    reader.releaseLock();
  }

  return { bytes: Buffer.concat(chunks).subarray(0, maxBytes), exceeded };
};

export const readLimitedRequestBody = async (
  request: Request,
  maxBytes: number,
): Promise<string | null> => {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) {
    return null;
  }

  const { bytes, exceeded } = await readLimitedBytes(request.body, maxBytes);
  return exceeded ? null : bytes.toString("utf8");
};

const decodeText = (bytes: Uint8Array, contentType: string) => {
  const charset = contentType.match(/charset="?([^;"\s]+)/i)?.[1];
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
};

const isJson = (contentType: string) => /[/+]json\b/i.test(contentType);

export const readLimitedResponseBody = async (response: ReadableResponse) => {
  if ([204, 205, 304].includes(response.status)) {
    return null;
  }

  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  const tooLarge = response.body && declaredLength > MAX_HTTP_RESPONSE_BYTES;
  if (tooLarge) {
    await response.body?.cancel().catch(() => {});
  }

  const { bytes, exceeded } = tooLarge
    ? { bytes: Buffer.alloc(0), exceeded: true }
    : await readLimitedBytes(response.body, MAX_HTTP_RESPONSE_BYTES);
  if (exceeded) {
    throw new NonRetriableError(
      "HTTP Request step: The answer is too large. The limit is 1 MB.",
    );
  }
  if (bytes.byteLength === 0) {
    return null;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const text = decodeText(bytes, contentType);
  if (!isJson(contentType)) {
    return text;
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new NonRetriableError(
      "HTTP Request step: The answer says it is JSON but isn't valid.",
      { cause: error },
    );
  }
};

const findMessage = (value: unknown): string | undefined => {
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value)) {
    return findMessage(value[0]);
  }
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  for (const key of [
    "message",
    "error_description",
    "detail",
    "error",
    "errors",
    "title",
  ]) {
    const message = findMessage(record[key]);
    if (message) {
      return message;
    }
  }
  return undefined;
};

export const readErrorMessage = async (
  response: Omit<ReadableResponse, "status">,
) => {
  try {
    const { bytes } = await readLimitedBytes(
      response.body,
      MAX_ERROR_BODY_BYTES,
    );
    const contentType = response.headers.get("content-type") ?? "";
    const text = decodeText(bytes, contentType).trim();
    let message = text;
    try {
      message = findMessage(JSON.parse(text)) ?? text;
    } catch {
      if (/^\s*<(!doctype|html)/i.test(text)) {
        message = text.match(/<title[^>]*>([^<]*)/i)?.[1] ?? "";
      }
    }

    message = message.replace(/\s+/g, " ").trim();
    return message.length > 300 ? `${message.slice(0, 300)}…` : message;
  } catch {
    return "";
  }
};
