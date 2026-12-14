import { isSearchSection } from "@/lib/searchSections";
import { MORE_LIMIT, searchSite } from "@/lib/siteSearch";

/**
 * The search palette's results: `?q=…&seccao=…`, one section of the site's search at a time (lib/siteSearch.ts), so
 * the palette shows the first ones as soon as they come. Kept a minute by the browser and Cloudflare: typing the same
 * words again doesn't ask the API twice. `limite=20` is «Mostrar mais»: that section with up to 20; any other value is
 * the usual 5.
 */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const section = params.get("seccao") ?? "";
  if (!isSearchSection(section)) return Response.json({ error: "unknown_section" }, { status: 400 });
  const limit = params.get("limite") === String(MORE_LIMIT) ? MORE_LIMIT : undefined;
  const result = await searchSite(params.get("q") ?? "", { only: section, limit });
  // «Ver mais pessoas» is /procurar's: the palette only needs the hits.
  const body =
    result.state === "done"
      ? { ...result, groups: result.groups.map((group) => ({ key: group.key, label: group.label, hits: group.hits, more: group.more })) }
      : result;
  // A failed search is never kept: the next try should reach the API again.
  const cacheControl = result.state === "error" ? "no-store" : "public, max-age=60, s-maxage=60";
  return Response.json(body, { headers: { "Cache-Control": cacheControl } });
}
