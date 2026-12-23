export const DEFAULT_RETURN_PATH = "/workflows";

const BASE = "http://internal.invalid";
const DISALLOWED = /^\/(login|signup|api|monitoring)(\/|$)/;

export const getSafeReturnPath = (value: unknown): string => {
  if (typeof value !== "string" || !value.startsWith("/")) {
    return DEFAULT_RETURN_PATH;
  }

  try {
    const url = new URL(value, BASE);
    if (
      url.origin !== BASE ||
      url.pathname === "/" ||
      url.pathname.startsWith("//") ||
      DISALLOWED.test(url.pathname)
    ) {
      return DEFAULT_RETURN_PATH;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_RETURN_PATH;
  }
};

const withReturnPath = (path: string, returnTo: unknown) => {
  const next = getSafeReturnPath(returnTo);
  return next === DEFAULT_RETURN_PATH
    ? path
    : `${path}?next=${encodeURIComponent(next)}`;
};

export const loginPath = (returnTo?: unknown) =>
  withReturnPath("/login", returnTo);

export const signupPath = (returnTo?: unknown) =>
  withReturnPath("/signup", returnTo);

export const pathWithSearch = (
  path: string,
  searchParams: Record<string, string | string[] | undefined>,
) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    for (const item of [value].flat()) {
      if (item !== undefined) query.append(key, item);
    }
  }
  const search = query.toString();
  return search ? `${path}?${search}` : path;
};
