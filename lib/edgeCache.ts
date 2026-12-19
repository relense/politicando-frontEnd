import type { CacheTag } from "@/lib/api/cacheTags";

/**
 * What Cloudflare keeps of each page, set by proxy.ts. `Cloudflare-CDN-Cache-Control` is read by Cloudflare only (browsers
 * never see it) and leaves Next's own Cache-Control as is. Unlike `s-maxage`, it lets Cloudflare honour
 * `stale-while-revalidate` (refresh in the background) and `stale-if-error` (keep serving the last good copy while the site
 * answers 5xx: an API outage makes these pages answer 500, never a calm empty page that would be kept).
 *
 * `Cache-Tag` names the backend's data each page shows (lib/api/cacheTags.ts): the backend's ping (POST /api/revalidate)
 * clears those pages from Cloudflare at once (lib/cloudflare.ts), so a day is safe. The busy pages carry no tags: they
 * expire before a ping would matter, and the news scan pings every 15 minutes.
 *
 * Only the plain address is kept: with a query (a filter, a search, another page) each address is drawn per visit, and
 * the front page with the reader's saved feed or layout (cookies) is drawn for them.
 */
const DAY = 86400;
const WEEK = 7 * DAY;

type Rule = { path: RegExp; seconds: number; stale: number; ifError: number; tags: CacheTag[] };

/** A page, or a page and everything under it. */
const at = (base: string, nested = false) => new RegExp(`^${base.replace(/\//g, "\\/")}${nested ? "(?:\\/.*)?" : ""}$`);

const day = (path: RegExp, tags: CacheTag[]): Rule => ({ path, seconds: DAY, stale: DAY, ifError: WEEK, tags });
const brief = (path: RegExp, seconds: number, stale: number): Rule => ({ path, seconds, stale, ifError: DAY, tags: [] });

const RULES: Rule[] = [
  // Change a few times a day at most (the backend's jobs), and each job's ping clears them.
  day(at("/parlamento"), ["parliament"]),
  day(at("/governo", true), ["government", "parliament"]),
  day(at("/presidente"), ["government"]),
  day(at("/orcamento", true), ["budget"]),
  day(at("/contratos", true), ["contracts", "records", "elections"]),
  day(at("/historia"), ["government", "elections", "parliament"]),
  day(at("/legislaturas", true), ["parliament", "records", "government"]),
  day(at("/percursos"), ["elections", "government", "parliament"]),
  day(/^\/deputados\/[^/]+$/, ["parliament", "government", "records"]),
  day(/^\/autarcas\/[^/]+$/, ["elections", "parliament"]),
  day(at("/sitios", true), ["elections", "parliament"]),
  day(at("/partidos"), ["parliament"]),
  day(at("/eleicoes", true), ["elections", "parliament"]),
  day(at("/registo", true), ["records", "parliament", "government"]),
  day(at("/interesses"), ["records", "contracts"]),
  day(at("/como-ser-deputado"), ["elections", "government", "parliament"]),
  // Busy pages: the news every 15 minutes, the agenda by the time of the visit. Stale for up to Next's expireTime (2 h);
  // the agenda groups by day, so its stale copy lasts 5 minutes.
  brief(at("/"), 60, 7140),
  brief(at("/agenda"), 60, 300),
  brief(at("/iniciativas"), 300, 6900),
  brief(at("/editorial"), 300, 6900),
  brief(at("/forum"), 300, 6900),
  brief(/^\/partido\/[^/]+$/, 300, 6900),
];

/** The backend tags some page carries: the only ones worth clearing from Cloudflare. */
export const EDGE_TAGS: ReadonlySet<CacheTag> = new Set(RULES.flatMap((rule) => rule.tags));

export function edgeHeaders(
  pathname: string,
  { query, readerCookie }: { query: boolean; readerCookie: boolean },
): Record<string, string> | null {
  if (query) return null;
  if (pathname === "/" && readerCookie) return null;
  const rule = RULES.find((candidate) => candidate.path.test(pathname));
  if (!rule) return null;
  const headers: Record<string, string> = {
    "Cloudflare-CDN-Cache-Control": `max-age=${rule.seconds}, stale-while-revalidate=${rule.stale}, stale-if-error=${rule.ifError}`,
  };
  if (rule.tags.length > 0) headers["Cache-Tag"] = rule.tags.join(",");
  // The busy pages: what Cloudflare kept them by before, still there should its rule not read the header above.
  if (rule.tags.length === 0) headers["Cache-Control"] = `public, s-maxage=${rule.seconds}, stale-while-revalidate=${rule.stale}`;
  return headers;
}
