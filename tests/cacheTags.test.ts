import { describe, expect, it } from "vitest";
import { CACHE_TAGS, tagsFor } from "@/lib/api/cacheTags";

describe("what each cached request is tagged with, for the backend's ping (POST /api/revalidate)", () => {
  it("news: stories, Hoje em 5, articles and the sitemap", () => {
    for (const path of ["/stories?limit=20", "/stories/472", "/today", "/articles?limit=20&party=ps", "/articles/100", "/sitemap/articles"])
      expect(tagsFor(path)).toEqual(["news"]);
  });
  it("the podcast, the agenda, the blog and the Parliament", () => {
    expect(tagsFor("/podcast/latest")).toEqual(["podcast"]);
    expect(tagsFor("/podcast?limit=11")).toEqual(["podcast"]);
    expect(tagsFor("/agenda?from=2026-11-19")).toEqual(["agenda"]);
    expect(tagsFor("/editorial?limit=50")).toEqual(["blog"]);
    for (const path of ["/parliament", "/deputies/1", "/initiatives?party=ps", "/parties/ps/votes?limit=20", "/legislatures"])
      expect(tagsFor(path)).toEqual(["parliament"]);
  });
  it("the Government and the President, «Passa ou chumba?» and the Budget", () => {
    for (const path of ["/government/members/abc", "/president", "/people/deputy/12/path", "/governments/history"])
      expect(tagsFor(path)).toEqual(["government"]);
    expect(tagsFor("/predictions/open?limit=6")).toEqual(["predictions"]);
    expect(tagsFor("/budget/2027/proposals?limit=20")).toEqual(["budget"]);
  });
  it("elections: the menu and every result, dropped when a deploy changes the archive", () => {
    for (const path of [
      "/elections",
      "/elections?type=regionais",
      "/elections/referendo-2007-ivg",
      "/elections/regionais-madeira-2000/places/LOCAL-310300",
    ])
      expect(tagsFor(path)).toEqual(["elections"]);
  });
  it("places and local officials go with the elections: the backend sends elections when either changes", () => {
    for (const path of ["/places/LOCAL-010100", "/places?q=lisboa", "/local-officials/marta-quintela"])
      expect(tagsFor(path)).toEqual(["elections"]);
  });
  it("contracts, and the records (cases and declared interests)", () => {
    for (const path of ["/contracts?limit=20", "/contracts/20000000", "/contracts/stats?by=year"])
      expect(tagsFor(path)).toEqual(["contracts"]);
    for (const path of ["/cases?limit=20", "/cases/12", "/cases/glossary", "/interests?deputy=1", "/interests/contracts"])
      expect(tagsFor(path)).toEqual(["records"]);
  });
  it("nothing for the rest", () => {
    expect(tagsFor("/me")).toEqual([]);
  });
  it("names the eleven the backend sends (docs/revalidate.md)", () => {
    expect([...CACHE_TAGS].sort()).toEqual([
      "agenda",
      "blog",
      "budget",
      "contracts",
      "elections",
      "government",
      "news",
      "parliament",
      "podcast",
      "predictions",
      "records",
    ]);
  });
});

describe("request() tags its cached requests", () => {
  it("adds the tag to a cached request, keeping its own, and none to an uncached one", async () => {
    const { vi } = await import("vitest");
    const { z } = await import("zod");
    const calls: RequestInit[] = [];
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      calls.push(init ?? {});
      return new Response("{}", { status: 200 });
    });
    const { request } = await import("@/lib/api/client");
    await request("/stories?limit=20", z.object({}), { next: { revalidate: 60 } });
    await request("/editorial", z.object({}), { next: { revalidate: 60, tags: ["mine"] } } as { next: { revalidate: number } });
    await request("/stories/1/comments", z.object({}), { cache: "no-store" });
    spy.mockRestore();
    const tags = (init: RequestInit) => (init as { next?: { tags?: string[] } }).next?.tags;
    expect(tags(calls[0]!)).toEqual(["news"]);
    expect(tags(calls[1]!)).toEqual(["mine", "blog"]);
    expect(tags(calls[2]!)).toBeUndefined();
  });
});
