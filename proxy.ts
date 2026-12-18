import { NextResponse, type NextRequest } from "next/server";
import { FEED_COOKIE } from "@/lib/feedFilter";
import { FEED_VIEW_COOKIE } from "@/lib/feedViewCookie";

/**
 * The front page, the agenda and the lists with filters, at their plain address: the same for everyone, so Cloudflare may keep them
 * a short while (bots crawl them all day). They stay pages drawn per visit, not ISR: Next's router takes a prerendered
 * page to be the same whatever the query, so the filters' links would all show the plain page.
 * - An address with a query (a filter, a search, another page) is left as is: no-store, from Next.
 * - The front page reads the reader's saved feed and layout (cookies): left as is with either cookie. Cloudflare must not
 *   keep the front page for a request that carries them.
 * Next leaves a Cache-Control already set on a page drawn per visit; nothing here sets a cookie.
 */
const KEPT_SECONDS: Record<string, number> = {
  "/": 60,
  "/agenda": 60,
  "/iniciativas": 300,
  "/editorial": 300,
  "/sitios": 300,
  // Change a few times a day at most (the backend's jobs): an hour.
  "/parlamento": 3600,
  "/orcamento": 3600,
  "/contratos": 3600,
  "/governo": 3600,
  "/historia": 3600,
  // Few posts yet; kept briefly so new threads still show soon.
  "/forum": 300,
};
/** Next's expireTime (next.config.ts): the pages kept by Next serve stale up to there, and so do these. */
const EXPIRE_SECONDS = 7200;
/**
 * How long a stale copy may be served instead, where up to expireTime is too long: the agenda groups by day and reads
 * the time of the visit; the Government and the history count up to the day of the visit.
 */
const STALE_SECONDS: Record<string, number> = { "/agenda": 300, "/governo": 300, "/historia": 300 };

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const seconds = KEPT_SECONDS[request.nextUrl.pathname];
  const plain = !request.nextUrl.search && (request.method === "GET" || request.method === "HEAD");
  const reader = request.nextUrl.pathname === "/" && (request.cookies.has(FEED_COOKIE) || request.cookies.has(FEED_VIEW_COOKIE));
  if (seconds && plain && !reader) {
    const stale = STALE_SECONDS[request.nextUrl.pathname] ?? EXPIRE_SECONDS - seconds;
    response.headers.set("Cache-Control", `public, s-maxage=${seconds}, stale-while-revalidate=${stale}`);
  }
  return response;
}

export const config = {
  matcher: [
    "/",
    "/agenda",
    "/iniciativas",
    "/editorial",
    "/sitios",
    "/parlamento",
    "/orcamento",
    "/contratos",
    "/governo",
    "/historia",
    "/forum",
  ],
};
