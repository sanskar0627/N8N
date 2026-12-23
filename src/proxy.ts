import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import { loginPath } from "@/features/auth/lib/return-path";

export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();

  const { pathname, searchParams } = request.nextUrl;
  const search = new URLSearchParams(searchParams);
  search.delete("_rsc");
  const query = search.toString();
  return NextResponse.redirect(
    new URL(loginPath(query ? `${pathname}?${query}` : pathname), request.url),
  );
}

export const config = {
  matcher: [
    "/home/:path*",
    "/templates/:path*",
    "/settings/:path*",
    "/help",
    "/workflows/:path*",
    "/credentials/:path*",
    "/executions/:path*",
  ],
};
