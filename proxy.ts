import { NextResponse, type NextRequest } from "next/server";
import { edgeHeaders } from "@/lib/edgeCache";
import { FEED_COOKIE } from "@/lib/feedFilter";
import { FEED_VIEW_COOKIE } from "@/lib/feedViewCookie";

/**
 * What Cloudflare keeps of each page and the data it shows (lib/edgeCache.ts), at its plain address. The pages stay
 * drawn per visit or kept by Next as they are: Next's router takes a prerendered page to be the same whatever the query,
 * so the filters' links would all show the plain page.
 * - An address with a query (a filter, a search, another page) is left as is: no-store, from Next.
 * - The front page reads the reader's saved feed and layout (cookies): left as is with either cookie.
 * Next leaves a Cache-Control already set on a page drawn per visit; nothing here sets a cookie.
 */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  if (request.method !== "GET" && request.method !== "HEAD") return response;
  const headers = edgeHeaders(request.nextUrl.pathname, {
    query: request.nextUrl.search !== "",
    readerCookie: request.cookies.has(FEED_COOKIE) || request.cookies.has(FEED_VIEW_COOKIE),
  });
  for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
  return response;
}

// Every page lib/edgeCache.ts keeps. Written out here: Next reads the matcher without running the code.
export const config = {
  matcher: [
    "/",
    "/parlamento",
    "/governo/:path*",
    "/presidente",
    "/orcamento/:path*",
    "/contratos/:path*",
    "/historia",
    "/legislaturas/:path*",
    "/percursos",
    "/deputados/:id",
    "/autarcas/:id",
    "/sitios/:path*",
    "/partidos",
    "/eleicoes/:path*",
    "/registo/:path*",
    "/interesses",
    "/como-ser-deputado",
    "/agenda",
    "/iniciativas",
    "/editorial",
    "/forum",
    "/partido/:name",
  ],
};
