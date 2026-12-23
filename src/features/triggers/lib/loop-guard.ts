export const HOPS_HEADER = "x-m9m-hops";

const MAX_HOPS = 5;

export const LOOP_MESSAGE =
  "This workflow keeps starting itself, so it was stopped. Remove the HTTP Request step that calls its own link, or put a Condition before it.";

export const readHops = (headers: Headers) => {
  const hops = Number(headers.get(HOPS_HEADER) ?? 0);
  return Number.isInteger(hops) && hops > 0 ? hops : 0;
};

export const isLoop = (hops: number) => hops > MAX_HOPS;

export const markWorkflowCall = (
  url: URL,
  headers: Headers,
  hops: number | undefined,
) => {
  if (url.pathname.startsWith("/api/webhooks/")) {
    headers.set(HOPS_HEADER, String((hops ?? 0) + 1));
  }
};
