import { NonRetriableError } from "inngest";
import { readLimitedBytes } from "@/features/executions/lib/limited-response";
import {
  type PinnedResponse,
  pinnedRequest,
} from "@/features/executions/lib/pinned-fetch";
import { assertSafeHttpUrl } from "@/features/executions/lib/safe-http-url";
import { withoutStepPrefix } from "@/features/executions/lib/step-summary";
import { type Feed, FeedError, findFeedLink, parseFeed } from "./parse-feed";

const MAX_FEED_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 15_000;

export type FeedVersion = { etag?: string; lastModified?: string };

export type FetchedFeed = {
  feed: Feed;
  address: string;
  version: FeedVersion;
};

const explainStatus = (status: number) => {
  if (status === 401 || status === 403) {
    return "This website doesn't let apps read this feed.";
  }
  if (status === 404 || status === 410) {
    return "There is no feed at this address. Check it for typos.";
  }
  if (status === 429) {
    return "This website is limiting how often it can be read. It is tried again at the next check.";
  }
  return status >= 500
    ? "This website is having problems right now."
    : `This website answered with status ${status} instead of a feed.`;
};

const request = async (
  address: string,
  version: FeedVersion,
  signal: AbortSignal,
) => {
  let next = address;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const target = await assertSafeHttpUrl(next);
    const headers = new Headers({
      accept:
        "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5",
    });
    if (version.etag) headers.set("if-none-match", version.etag);
    if (version.lastModified) {
      headers.set("if-modified-since", version.lastModified);
    }
    const response = await pinnedRequest(target.url, target.addresses, {
      method: "GET",
      headers,
      signal,
    });
    const location = response.headers.get("location");
    if (![301, 302, 303, 307, 308].includes(response.status) || !location) {
      return { response, address: target.url.href };
    }
    await response.body?.cancel();
    if (!URL.canParse(location, target.url)) break;
    next = new URL(location, target.url).href;
  }
  throw new FeedError("This address keeps sending visitors somewhere else.");
};

const decode = (bytes: Uint8Array, contentType: string) => {
  const start = new TextDecoder("latin1").decode(bytes.subarray(0, 200));
  const charset =
    contentType.match(/charset="?([^;"\s]+)/i)?.[1] ??
    start.match(/^[^<]{0,3}<\?xml[^>]*\bencoding=["']([\w-]+)/i)?.[1];
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
};

const readBody = async (response: PinnedResponse) => {
  const { bytes, exceeded } = await readLimitedBytes(
    response.body,
    MAX_FEED_BYTES,
  );
  if (exceeded) {
    throw new FeedError("This feed is too large. The limit is 5 MB.");
  }
  return decode(bytes, response.headers.get("content-type") ?? "");
};

const readVersion = (headers: Headers): FeedVersion => {
  const read = (name: string) => {
    const value = headers.get(name);
    return value && value.length <= 300 ? value : undefined;
  };
  return { etag: read("etag"), lastModified: read("last-modified") };
};

const load = async (
  address: string,
  version: FeedVersion,
  signal: AbortSignal,
  mayLookFurther: boolean,
): Promise<FetchedFeed | null> => {
  const { response, address: finalAddress } = await request(
    address,
    version,
    signal,
  );
  if (response.status === 304) return null;
  if (response.status < 200 || response.status > 299) {
    await response.body?.cancel();
    throw new FeedError(explainStatus(response.status));
  }

  const text = await readBody(response);
  try {
    return {
      feed: parseFeed(text, finalAddress),
      address,
      version: readVersion(response.headers),
    };
  } catch (error) {
    const link = mayLookFurther ? findFeedLink(text, finalAddress) : null;
    if (!link || !(error instanceof FeedError)) throw error;
    return load(link, {}, signal, false);
  }
};

export const fetchFeed = async (
  address: string,
  {
    version = {},
    findOnPage = false,
    timeoutMs = TIMEOUT_MS,
  }: { version?: FeedVersion; findOnPage?: boolean; timeoutMs?: number } = {},
) => {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    return await load(address, version, signal, findOnPage);
  } catch (error) {
    if (error instanceof FeedError) throw error;
    if (signal.aborted) {
      throw new FeedError("This website took too long to answer.");
    }
    throw new FeedError(
      error instanceof NonRetriableError
        ? withoutStepPrefix(error.message)
        : "This website can't be reached right now.",
      { cause: error },
    );
  }
};
