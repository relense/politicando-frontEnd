import { NextResponse, type NextRequest } from "next/server";
import { FEED_COOKIE } from "@/lib/feedFilter";
import { FEED_VIEW_COOKIE } from "@/lib/feedViewCookie";

/**
 * The front page and the lists are kept by Next and Cloudflare at their plain address, the same for everyone. An address
 * with a query (a filter, a search, another page) is drawn per visit, by a copy of the page under /_dinamico; so is the
 * front page for a reader with a saved feed or layout (their cookies). Cloudflare must not keep the front page for a
 * request with those cookies. The copies have no address of their own.
 */
export const PER_VISIT = "/_dinamico";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === PER_VISIT || pathname.startsWith(`${PER_VISIT}/`)) return new NextResponse(null, { status: 404 });
  const reader = pathname === "/" && (request.cookies.has(FEED_COOKIE) || request.cookies.has(FEED_VIEW_COOKIE));
  if (!search && !reader) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = pathname === "/" ? PER_VISIT : `${PER_VISIT}${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = { matcher: ["/", "/iniciativas", "/editorial", "/sitios", "/_dinamico", "/_dinamico/:path*"] };
