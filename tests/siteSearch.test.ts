import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { matchesAll, SEARCH_GROUPS, searchSite } from "@/lib/siteSearch";
import { handlers } from "@/mocks/handlers";

// One search across the site (/procurar): each section the API can already search, asked together, a few hits each.
const server = setupServer(...handlers);
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const group = (result: Awaited<ReturnType<typeof searchSite>>, key: string) =>
  result.state === "done" ? result.groups.find((entry) => entry.key === key) : undefined;

describe("matching a name", () => {
  it("every word, accents and case ignored, parts of words too", () => {
    expect(matchesAll("Águeda", "agueda")).toBe(true);
    expect(matchesAll("Marta Quintela", "quint mar")).toBe(true);
    expect(matchesAll("Marta Quintela", "marta silva")).toBe(false);
  });
});

describe("the site's search", () => {
  it("needs at least 2 letters, so a party's acronym is enough", async () => {
    expect(await searchSite("a")).toEqual({ state: "too_short" });
    expect(await searchSite("   ")).toEqual({ state: "too_short" });
    expect(group(await searchSite("PS"), "partidos")?.hits).toContainEqual({
      title: "Partido Socialista",
      meta: "PS",
      href: "/partido/ps",
    });
  });

  it("finds Government members under Pessoas, linking to their page", async () => {
    const people = group(await searchSite("Teresa Monforte"), "pessoas");
    expect(people?.hits[0]).toEqual({
      title: "Teresa Monforte",
      meta: "Ministra das Finanças",
      href: expect.stringMatching(/^\/governo\//),
    });
  });

  it("finds podcast episodes by title, linking to the episode on Spotify", async () => {
    const podcast = group(await searchSite("conselho de ministros"), "podcast");
    expect(podcast?.hits).toEqual([
      {
        title: "14 nov. · O que o Governo aprovou em Conselho de Ministros",
        meta: "Podcast",
        href: "https://open.spotify.com/episode/0000000000TesteEpis01",
      },
    ]);
  });

  it("an exact Budget proposal number comes first, and only there", async () => {
    const result = await searchSite("1260c");
    expect(result.state === "done" && result.groups[0]?.key).toBe("exato");
    const exact = group(result, "exato");
    expect(exact?.hits).toHaveLength(1);
    expect(exact?.hits[0]).toMatchObject({
      meta: "OE 2027 · proposta n.º 1260C",
      href: expect.stringMatching(/^\/orcamento\/2027\/proposta\//),
    });
    expect(group(result, "orcamento")?.hits.some((hit) => hit.href === exact?.hits[0]?.href) ?? false).toBe(false);
  });

  it("an exact initiative number comes first, with or without its type's abbreviation", async () => {
    for (const q of ["398", "n.º 398", "PPL 398"]) {
      const exact = group(await searchSite(q), "exato");
      expect(exact?.hits[0]).toEqual({
        title: expect.any(String),
        meta: "Proposta de Lei · n.º 398",
        href: "/iniciativas/4998",
      });
    }
    // The wrong type's abbreviation finds no exact match.
    expect(group(await searchSite("PJL 398"), "exato")).toBeUndefined();
  });

  it("finds Budget proposals from every year, with a link to this year's list", async () => {
    const budget = group(await searchSite("propinas"), "orcamento");
    expect(budget?.hits).toEqual([
      { title: "Artigo 30.º · Propinas", meta: "OE 2026 · proposta n.º 40C", href: "/orcamento/2026/proposta/26002" },
    ]);
  });

  it("an older API without the every-year search still finds this year's proposals", async () => {
    server.use(http.get("*/api/v2/budget/proposals", () => HttpResponse.json({ error: "not_found" }, { status: 404 })));
    expect(group(await searchSite("irs"), "orcamento")?.hits[0]).toMatchObject({ href: "/orcamento/2027/proposta/28301" });
    expect(group(await searchSite("propinas"), "orcamento")).toBeUndefined();
  });

  it("a Budget number typed with a dash or a space is still exact, from any year", async () => {
    for (const q of ["1260-c", "1260 C"])
      expect(group(await searchSite(q), "exato")?.hits[0]).toMatchObject({ href: "/orcamento/2027/proposta/28301" });
    expect(group(await searchSite("40C"), "exato")?.hits[0]).toMatchObject({ meta: "OE 2026 · proposta n.º 40C" });
  });

  it("finds plenary votes, each naming its initiative's type and number, linking to the initiative", async () => {
    const votes = group(await searchSite("irs"), "votacoes");
    expect(votes?.hits[0]).toEqual({
      title: "Altera o Código do IRS para rendimentos do trabalho (7)",
      meta: "29-10-2026 · Votação final global · Aprovado · Projeto de Lei n.º 394",
      href: "/iniciativas/4994",
    });
  });

  it("finds blog posts, linking to them", async () => {
    const blog = group(await searchSite("como se faz"), "blog");
    expect(blog?.hits[0]).toMatchObject({ title: "Como se faz uma lei", href: "/editorial/como-se-faz-uma-lei" });
  });

  it("finds upcoming agenda events, linking to them on the agenda", async () => {
    const agenda = group(await searchSite("conselho de ministros"), "agenda");
    expect(agenda?.hits[0]).toMatchObject({ title: "Conselho de Ministros", href: "/agenda#evento-conselho-ministros" });
    expect(agenda?.hits[0]?.meta).toMatch(/^Governo · /);
  });

  it("words are never an exact reference", async () => {
    expect(group(await searchSite("irs"), "exato")).toBeUndefined();
  });

  it("one section on its own, for the palette's requests", async () => {
    const result = await searchSite("agueda", { only: "sitios" });
    expect(result.state === "done" && result.groups.map((entry) => entry.key)).toEqual(["sitios"]);
  });

  it("finds a mayor under Pessoas, linking to their page", async () => {
    // The fixtures also have a minister by that name: both are found.
    const people = group(await searchSite("Marta Quintela"), "pessoas");
    expect(people?.hits).toContainEqual({
      title: "Marta Quintela",
      meta: "Presidente da Câmara Municipal de Águeda · PS",
      href: "/autarcas/marta-quintela",
    });
  });

  it("finds anyone elected locally by name (backend: GET /local-officials/search): a junta's president links to the parish", async () => {
    const { searchLocalOfficials } = await import("@/lib/api/localOfficials");
    const [first] = await searchLocalOfficials("Fermentelos", 50).catch(() => []);
    expect(first).toBeUndefined(); // a place's name isn't a person's
    const found = await searchLocalOfficials("glória", 50);
    const president = found.find((item) => item.organ === "AF" && item.president)!;
    expect(president).toBeDefined();
    const people = group(await searchSite(president.name), "pessoas");
    expect(people?.hits).toContainEqual({
      title: president.name,
      meta: expect.stringMatching(/^Presidente da Junta de Freguesia de .+ \(.+\)/),
      href: `/sitios/${president.place.key}#orgaos`,
    });
  });

  it("pages through everyone elected locally: the same total on every page, a cursor to the next, none on the last", async () => {
    const { searchLocalOfficialsPage } = await import("@/lib/api/localOfficials");
    const first = await searchLocalOfficialsPage("glória", { limit: 2 });
    expect(first.items).toHaveLength(2);
    expect(first.total).toBeGreaterThan(2);
    expect(first.nextCursor).toEqual(expect.any(String));
    const second = await searchLocalOfficialsPage("glória", { limit: 2, cursor: first.nextCursor! });
    expect(second.total).toBe(first.total);
    expect(second.items.map((item) => `${item.name}|${item.place.key}|${item.organ}`)).not.toContain(
      `${first.items[0]!.name}|${first.items[0]!.place.key}|${first.items[0]!.organ}`,
    );
    const all = await searchLocalOfficialsPage("glória", { limit: 50 });
    expect(all.nextCursor).toBeNull();
    // A cursor that isn't one.
    await expect(searchLocalOfficialsPage("glória", { cursor: "não-é-um-cursor" })).rejects.toMatchObject({
      status: 400,
      code: "invalid_cursor",
    });
  });

  it("Pessoas shows 5 and carries what «Ver mais pessoas» needs: every match counted, the next page's cursor", async () => {
    const people = group(await searchSite("lacerda"), "pessoas");
    expect(people?.hits).toHaveLength(5);
    expect(people?.people?.localTotal).toBe(15);
    expect(people?.people?.locals).toHaveLength(10);
    expect(people?.people?.nextCursor).toEqual(expect.any(String));
    expect(people?.people?.q).toBe("lacerda");
  });

  it("an older local search without paging: its items are the whole answer", async () => {
    const { searchLocalOfficialsPage } = await import("@/lib/api/localOfficials");
    server.use(http.get("*/api/v2/local-officials/search", () => HttpResponse.json({ items: [] })));
    expect(await searchLocalOfficialsPage("glória")).toEqual({ items: [], total: 0, nextCursor: null });
  });

  it("an older API without the local search still finds mayors from the places list", async () => {
    server.use(http.get("*/api/v2/local-officials/search", () => HttpResponse.json({ error: "not_found" }, { status: 404 })));
    const people = group(await searchSite("Marta Quintela"), "pessoas");
    expect(people?.hits).toContainEqual(expect.objectContaining({ title: "Marta Quintela", href: "/autarcas/marta-quintela" }));
  });

  it("the local search's answer is read tolerantly: a bad item is left out, a vereador links to the câmara", async () => {
    server.use(
      http.get("*/api/v2/local-officials/search", () =>
        HttpResponse.json({
          items: [
            {
              name: "Lívia Exemplo",
              organ: "CM",
              role: null,
              place: { key: "LOCAL-130300", name: "Felgueiras", level: "municipality" },
              municipality: null,
              list: "PS",
              label: "Partido Socialista",
              parties: ["ps"],
              localOfficialId: null,
              election: "autarquicas-2025",
            },
            { name: 3 },
          ],
          total: 2,
        }),
      ),
    );
    const people = group(await searchSite("livia exemplo"), "pessoas");
    expect(people?.hits).toEqual([
      { title: "Lívia Exemplo", meta: "Câmara Municipal de Felgueiras · PS", href: "/sitios/LOCAL-130300#orgaos" },
    ]);
  });

  it("finds a place under Sítios, saying what kind it is", async () => {
    const places = group(await searchSite("agueda"), "sitios");
    expect(places?.hits[0]).toEqual({ title: "Águeda", meta: "Município · distrito de Aveiro", href: "/sitios/LOCAL-010100" });
  });

  it("finds Budget proposals, with a link to all of them in the Budget's own list", async () => {
    const budget = group(await searchSite("irs"), "orcamento");
    expect(budget?.hits[0]).toMatchObject({ title: "Artigo 9.º do Código do IRS", href: "/orcamento/2027/proposta/28301" });
    expect(budget?.more).toBe("/orcamento?q=irs#propostas");
  });

  it("the sections' order: an exact reference, the Budget and Parliament, then people, news and the rest", () => {
    expect(SEARCH_GROUPS.map((entry) => entry.key)).toEqual([
      "exato",
      "orcamento",
      "iniciativas",
      "votacoes",
      "pessoas",
      "partidos",
      "noticias",
      "historias",
      "blog",
      "podcast",
      "agenda",
      "contratos",
      "sitios",
      "forum",
    ]);
  });

  it("groups with nothing found are left out; the groups keep the page's order", async () => {
    const result = await searchSite("agueda");
    expect(result.state).toBe("done");
    if (result.state !== "done") return;
    expect(result.groups.every((entry) => entry.hits.length > 0)).toBe(true);
    const order: string[] = SEARCH_GROUPS.map((entry) => entry.key);
    const keys = result.groups.map((entry) => entry.key);
    expect([...keys].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(keys);
  });

  it("one section down doesn't stop the others; everything down says so", async () => {
    server.use(http.get("*/api/v2/budget", () => HttpResponse.json({}, { status: 500 })));
    expect(group(await searchSite("agueda"), "sitios")).toBeDefined();
    server.use(http.get("*", () => HttpResponse.json({}, { status: 500 })));
    expect(await searchSite("agueda")).toEqual({ state: "error" });
  });
});
