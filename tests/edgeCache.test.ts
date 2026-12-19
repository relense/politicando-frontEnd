import { describe, expect, it } from "vitest";
import { EDGE_TAGS, edgeHeaders } from "@/lib/edgeCache";

const plain = { query: false, readerCookie: false };

describe("what Cloudflare keeps (Cloudflare-CDN-Cache-Control, which browsers never see) and the tags that clear it", () => {
  it("leaves Next's Cache-Control alone on the day-long pages", () => {
    expect(edgeHeaders("/parlamento", plain)?.["Cache-Control"]).toBeUndefined();
  });

  it("keeps the pages that change a few times a day for a day, serving the last good copy for a week if the site errors", () => {
    expect(edgeHeaders("/parlamento", plain)).toEqual({
      "Cloudflare-CDN-Cache-Control": "max-age=86400, stale-while-revalidate=86400, stale-if-error=604800",
      "Cache-Tag": "parliament",
    });
  });

  it("tags each day-long page with the data it shows, so the backend's ping clears just those", () => {
    const tags = (path: string) => edgeHeaders(path, plain)?.["Cache-Tag"];
    expect(tags("/governo")).toBe("government,parliament");
    expect(tags("/governo/abc")).toBe("government,parliament");
    expect(tags("/governo/cargos/primeiro-ministro")).toBe("government,parliament");
    expect(tags("/presidente")).toBe("government");
    expect(tags("/orcamento")).toBe("budget");
    expect(tags("/orcamento/2027/proposta/12")).toBe("budget");
    expect(tags("/contratos")).toBe("contracts,records,elections");
    expect(tags("/contratos/20000000")).toBe("contracts,records,elections");
    expect(tags("/contratos/entidade/500000000")).toBe("contracts,records,elections");
    expect(tags("/historia")).toBe("government,elections,parliament");
    expect(tags("/legislaturas")).toBe("parliament,records,government");
    expect(tags("/legislaturas/XVII")).toBe("parliament,records,government");
    expect(tags("/percursos")).toBe("elections,government,parliament");
    expect(tags("/deputados/1000")).toBe("parliament,government,records");
    expect(tags("/autarcas/marta-quintela")).toBe("elections,parliament");
    expect(tags("/sitios")).toBe("elections,parliament");
    expect(tags("/sitios/LOCAL-010100")).toBe("elections,parliament");
    expect(tags("/partidos")).toBe("parliament");
    expect(tags("/eleicoes")).toBe("elections,parliament");
    expect(tags("/eleicoes/legislativas-2025/LOCAL-010100")).toBe("elections,parliament");
    expect(tags("/registo")).toBe("records,parliament,government");
    expect(tags("/registo/12")).toBe("records,parliament,government");
    expect(tags("/interesses")).toBe("records,contracts");
    expect(tags("/como-ser-deputado")).toBe("elections,government,parliament");
  });

  it("keeps the busy pages briefly, with no tags: they expire before a ping would matter", () => {
    expect(edgeHeaders("/", plain)).toEqual({
      "Cloudflare-CDN-Cache-Control": "max-age=60, stale-while-revalidate=7140, stale-if-error=86400",
      // What Cloudflare kept them by before: still there, should its rule not read the header above.
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=7140",
    });
    expect(edgeHeaders("/agenda", plain)?.["Cloudflare-CDN-Cache-Control"]).toBe(
      "max-age=60, stale-while-revalidate=300, stale-if-error=86400",
    );
    for (const path of ["/iniciativas", "/editorial", "/forum", "/partido/ps"])
      expect(edgeHeaders(path, plain)?.["Cloudflare-CDN-Cache-Control"]).toBe(
        "max-age=300, stale-while-revalidate=6900, stale-if-error=86400",
      );
  });

  it("keeps nothing for an address with a query (a filter, a search, another page): each is drawn per visit", () => {
    for (const path of ["/", "/parlamento", "/contratos", "/governo", "/agenda"])
      expect(edgeHeaders(path, { query: true, readerCookie: false })).toBeNull();
  });

  it("keeps nothing for the front page drawn with the reader's saved feed or layout", () => {
    expect(edgeHeaders("/", { query: false, readerCookie: true })).toBeNull();
    // The cookie only shapes the front page.
    expect(edgeHeaders("/parlamento", { query: false, readerCookie: true })).not.toBeNull();
  });

  it("keeps nothing for the reader's own pages, the forum's threads, feedback, search or the API routes", () => {
    for (const path of [
      "/conta",
      "/guardadas",
      "/entrar",
      "/procurar",
      "/forum/geral",
      "/forum/geral/12",
      "/feedback",
      "/article/100",
      "/api/revalidate",
      "/stats/api/send",
      "/parlamentos",
      "/historia-x",
    ])
      expect(edgeHeaders(path, plain)).toBeNull();
  });

  it("names, as tags to clear, only backend tags some page carries", () => {
    expect([...EDGE_TAGS].sort()).toEqual(["budget", "contracts", "elections", "government", "parliament", "records"]);
  });
});
