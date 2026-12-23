import http from "node:http";
import https from "node:https";
import type { TcpNetConnectOpts } from "node:net";
import { pipeline, Readable } from "node:stream";
import zlib from "node:zlib";

export type PinnedAddress = {
  address: string;
  family: number;
};

export type PinnedResponse = {
  status: number;
  statusText: string;
  headers: Headers;
  body: ReadableStream<Uint8Array> | null;
};

type PinnedRequestInit = {
  method: string;
  headers: Headers;
  body?: string;
  signal?: AbortSignal;
};

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | PinnedAddress[],
  family?: number,
) => void;

const CONNECT_ATTEMPT_TIMEOUT_MS = 2_000;
const NO_BODY_STATUSES = [204, 205, 304];

export const createPinnedLookup = (addresses: PinnedAddress[]) => {
  return (
    _hostname: string,
    options: { all?: boolean } | LookupCallback,
    callback?: LookupCallback,
  ) => {
    const cb = typeof options === "function" ? options : callback;
    const opts = typeof options === "function" ? undefined : options;
    if (!cb) {
      throw new Error("DNS lookup callback is required");
    }
    if (!addresses[0]) {
      cb(
        new Error("No resolved addresses to pin") as NodeJS.ErrnoException,
        "",
      );
      return;
    }
    if (opts?.all) {
      cb(null, addresses);
      return;
    }
    cb(null, addresses[0].address, addresses[0].family);
  };
};

const toHeaders = (headers: http.IncomingHttpHeaders) => {
  const result = new Headers();
  for (const [key, value] of Object.entries(headers)) {
    for (const item of Array.isArray(value) ? value : [value ?? ""]) {
      result.append(key, item);
    }
  }
  return result;
};

const createDecoder = (encoding: string | null) => {
  switch (encoding?.trim().toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return zlib.createGunzip();
    case "deflate":
      return zlib.createInflate();
    case "br":
      return zlib.createBrotliDecompress();
    default:
      return null;
  }
};

const toBody = (
  response: http.IncomingMessage,
  method: string,
  headers: Headers,
) => {
  if (
    method === "HEAD" ||
    NO_BODY_STATUSES.includes(response.statusCode ?? 0)
  ) {
    response.resume();
    return null;
  }

  const decoder = createDecoder(headers.get("content-encoding"));
  if (!decoder) {
    return Readable.toWeb(response) as ReadableStream<Uint8Array>;
  }

  headers.delete("content-length");
  headers.delete("content-encoding");
  pipeline(response, decoder, () => {});
  return Readable.toWeb(decoder) as ReadableStream<Uint8Array>;
};

export const pinnedRequest = (
  url: URL,
  addresses: PinnedAddress[],
  { method, headers, body, signal }: PinnedRequestInit,
): Promise<PinnedResponse> => {
  const client = url.protocol === "https:" ? https : http;
  const requestHeaders = Object.fromEntries(headers.entries());
  requestHeaders["accept-encoding"] ??= "gzip, deflate, br";
  requestHeaders["user-agent"] ??= "M9M";
  if (body !== undefined) {
    requestHeaders["content-length"] = String(Buffer.byteLength(body));
  }

  return new Promise((resolve, reject) => {
    const request = client.request(
      url,
      {
        method,
        headers: requestHeaders,
        lookup: createPinnedLookup(addresses),
        autoSelectFamily: true,
        autoSelectFamilyAttemptTimeout: CONNECT_ATTEMPT_TIMEOUT_MS,
        agent: false,
        signal,
      } as https.RequestOptions & TcpNetConnectOpts,
      (response) => {
        try {
          const responseHeaders = toHeaders(response.headers);
          resolve({
            status: response.statusCode ?? 0,
            statusText: response.statusMessage ?? "",
            body: toBody(response, method, responseHeaders),
            headers: responseHeaders,
          });
        } catch (error) {
          response.destroy();
          reject(error);
        }
      },
    );

    request.on("error", reject);
    request.end(body);
  });
};
