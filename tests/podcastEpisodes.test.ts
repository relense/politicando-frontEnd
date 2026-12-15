import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { getEpisode, getEpisodePage, getLatestEpisode, mapEpisode } from "@/lib/api/podcast";
import { episodeAiLabel, episodePath, EPISODES_PATH } from "@/lib/podcast";
import { API, handlers } from "@/mocks/handlers";
import { podcastEpisodes } from "@/mocks/podcastFixtures";

const server = setupServer(...handlers);
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
const raw = {
  slug: "2026-12-14-um-episodio",
  url: "https://politicando.pt/podcast/2026-12-14-um-episodio",
  title: "14 dez. · Um episódio",
  summary: "O que se votou ontem.",
  publishedAt: "2026-12-14T07:00:00.000Z",
  durationSeconds: 420,
  episodeNumber: 12,
  imageUrl: "https://cdn.politicando.pt/img/abc.webp",
  audioUrl: "https://cdn.politicando.pt/podcast/episodes/abc.mp3",
  audioBytes: 6_000_000,
  aiGenerated: true,
  syntheticVoice: true,
  humanReviewed: false,
};

describe("podcast episodes", () => {
  it("reads an episode as the API sends it", () => {
    expect(mapEpisode(raw)).toEqual({
      slug: "2026-12-14-um-episodio",
      url: "https://politicando.pt/podcast/2026-12-14-um-episodio",
      title: "14 dez. · Um episódio",
      summary: "O que se votou ontem.",
      publishedAt: "2026-12-14T07:00:00.000Z",
      durationSeconds: 420,
      episodeNumber: 12,
      imageUrl: "https://cdn.politicando.pt/img/abc.webp",
      audioUrl: "https://cdn.politicando.pt/podcast/episodes/abc.mp3",
      audioBytes: 6_000_000,
      spotifyUrl: null,
      ai: { script: true, syntheticVoice: true, reviewed: false },
      parties: [],
      topics: [],
      chapters: [],
    });
  });

  it("leaves out an episode without a safe slug or title, and drops unsafe addresses", () => {
    expect(mapEpisode({ ...raw, slug: "../admin" })).toBeNull();
    expect(mapEpisode({ ...raw, slug: "Com Espaços" })).toBeNull();
    expect(mapEpisode({ ...raw, title: "" })).toBeNull();
    const episode = mapEpisode({
      ...raw,
      imageUrl: "https://example.com/x.jpg",
      audioUrl: "javascript:alert(1)",
      url: "javascript:alert(1)",
      summary: "<b>texto</b>",
    })!;
    expect(episode.imageUrl).toBeNull();
    expect(episode.audioUrl).toBeNull();
    expect(episode.url).toBeNull();
    expect(episode.summary).toBe("texto");
  });

  it("takes Spotify's episode link when the API sends one, and nothing else", () => {
    expect(mapEpisode({ ...raw, spotifyUrl: "https://open.spotify.com/episode/3SdtZYRNI9rFCjBRxnnkFJ?si=x" })!.spotifyUrl).toBe(
      "https://open.spotify.com/episode/3SdtZYRNI9rFCjBRxnnkFJ",
    );
    expect(mapEpisode({ ...raw, spotifyUrl: "https://open.spotify.com/show/6qMcWa60jvf3CqsSZtzPtT" })!.spotifyUrl).toBeNull();
  });

  it("says AI wrote it unless the API says otherwise", () => {
    const older: Record<string, unknown> = { ...raw };
    for (const key of ["aiGenerated", "syntheticVoice", "humanReviewed"]) delete older[key];
    expect(mapEpisode(older)!.ai).toEqual({ script: true, syntheticVoice: true, reviewed: false });
  });

  it("lists a page of episodes, skipping malformed ones", async () => {
    server.use(http.get(`${API}/podcast/episodes`, () => HttpResponse.json({ items: [raw, { slug: 1 }], total: 41, page: 2, limit: 20 })));
    const page = (await getEpisodePage(2))!;
    expect(page.items.map((item) => item.slug)).toEqual([raw.slug]);
    expect(page).toMatchObject({ total: 41, page: 2, pages: 3 });
  });

  it("has no list when the API doesn't have it yet or fails", async () => {
    server.use(http.get(`${API}/podcast/episodes`, () => HttpResponse.json({ error: { code: "not_found" } }, { status: 404 })));
    expect(await getEpisodePage(1)).toBeNull();
    server.use(http.get(`${API}/podcast/episodes`, () => HttpResponse.json({}, { status: 500 })));
    expect(await getEpisodePage(1)).toBeNull();
  });

  it("reads one episode with its show notes and neighbours; null when there is none", async () => {
    const first = podcastEpisodes[1]!;
    const episode = (await getEpisode(first.slug))!;
    expect(episode.slug).toBe(first.slug);
    expect(episode.notes.length).toBeGreaterThan(0);
    expect(episode.previous?.slug).toBe(podcastEpisodes[2]!.slug);
    expect(episode.next?.slug).toBe(podcastEpisodes[0]!.slug);
    expect(await getEpisode("2020-01-01-nao-existe")).toBeNull();
    expect(await getEpisode("../x")).toBeNull();
  });
});

describe("how an episode was made", () => {
  it("says it as on the play bar, from the API's flags", () => {
    expect(episodeAiLabel({ script: true, syntheticVoice: true, reviewed: false })).toBe("Guião gerado por IA, voz sintética");
    expect(episodeAiLabel({ script: true, syntheticVoice: false, reviewed: false })).toBe("Guião gerado por IA");
    expect(episodeAiLabel({ script: false, syntheticVoice: true, reviewed: false })).toBe("Voz sintética");
    expect(episodeAiLabel({ script: false, syntheticVoice: false, reviewed: true })).toBeNull();
  });

  it("links an episode's page, and the list on the blog", () => {
    expect(episodePath("2026-12-14-um-episodio")).toBe("/podcast/2026-12-14-um-episodio");
    expect(EPISODES_PATH).toBe("/editorial?tipo=podcast");
  });
});

describe("the play bar's episode page", () => {
  it("links the newest episode's page once the API sends its slug, and not before", async () => {
    expect((await getLatestEpisode())!.pagePath).toBeNull();
    server.use(
      http.get(`${API}/podcast/latest`, () => HttpResponse.json({ title: "14 dez. · Um episódio", slug: "2026-12-14-um-episodio" })),
    );
    expect((await getLatestEpisode())!.pagePath).toBe("/podcast/2026-12-14-um-episodio");
    server.use(http.get(`${API}/podcast/latest`, () => HttpResponse.json({ title: "14 dez. · Um episódio", slug: "../x" })));
    expect((await getLatestEpisode())!.pagePath).toBeNull();
  });
});

describe("chips, chapters, the script and related reading (asked of the backend)", () => {
  it("reads parties, topics and chapters; empty when absent or malformed", () => {
    const episode = mapEpisode({
      ...raw,
      parties: [{ slug: "chega", acronym: "CH", name: "CHEGA" }, { slug: "ps", acronym: "PS" }, { slug: 1 }],
      topics: [{ slug: "educacao", label: "Educação" }],
      chapters: [
        { start: 70, title: "Reações" },
        { start: 0, title: "Abertura" },
        { start: -5, title: "Mau" },
        { start: 30, title: "  " },
      ],
    })!;
    expect(episode.parties).toEqual([
      { slug: "chega", acronym: "CH", name: "CHEGA" },
      { slug: "ps", acronym: "PS", name: null },
    ]);
    expect(episode.topics).toEqual([{ slug: "educacao", label: "Educação" }]);
    // In order, from the start.
    expect(episode.chapters).toEqual([
      { start: 0, title: "Abertura" },
      { start: 70, title: "Reações" },
    ]);
    const older = mapEpisode(raw)!;
    expect([older.parties, older.topics, older.chapters]).toEqual([[], [], []]);
    expect(mapEpisode({ ...raw, parties: "x", chapters: 3 })!.chapters).toEqual([]);
  });

  it("reads the script as show notes and the related post, when sent", async () => {
    const first = podcastEpisodes[0]!;
    server.use(
      http.get(`${API}/podcast/episodes/:slug`, () =>
        HttpResponse.json({
          ...first,
          previous: null,
          next: null,
          scriptHtml: "<p>Bom dia.<script>x</script></p>",
          related: { kind: "editorial", slug: "o-que-muda", title: "O que muda?", excerpt: "Texto.", readingMinutes: 11 },
        }),
      ),
    );
    const episode = (await getEpisode(first.slug))!;
    expect(episode.script).toEqual([{ type: "element", tag: "p", href: null, children: [{ type: "text", text: "Bom dia." }] }]);
    expect(episode.related).toEqual({ path: "/editorial/o-que-muda", title: "O que muda?", excerpt: "Texto.", readingMinutes: 11 });
  });

  it("has no script or related post when absent, malformed or of an unknown kind", async () => {
    const first = podcastEpisodes[0]!;
    server.use(
      http.get(`${API}/podcast/episodes/:slug`, () =>
        HttpResponse.json({ ...first, previous: null, next: null, scriptHtml: 4, related: { kind: "video", slug: "x", title: "x" } }),
      ),
    );
    const episode = (await getEpisode(first.slug))!;
    expect(episode.script).toEqual([]);
    expect(episode.related).toBeNull();
  });
});
