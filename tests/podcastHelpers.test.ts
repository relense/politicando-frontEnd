import { afterEach, describe, expect, it, vi } from "vitest";
import { episodeDates, episodeMatches, latestTitleLink, nextEpisodeDay, podcastApps } from "@/lib/podcast";
import { isListened, listeningLabel, readProgress, saveProgress, storedProgress } from "@/lib/listening";

describe("where to listen", () => {
  it("lists only the apps the show is on: Spotify and RSS for now", () => {
    expect(podcastApps().map((app) => app.key)).toEqual(["spotify", "rss"]);
    expect(podcastApps()[0]!.url).toBe("https://open.spotify.com/show/6qMcWa60jvf3CqsSZtzPtT");
    expect(podcastApps()[1]!.url).toBe("https://api.politicando.pt/podcast.xml");
  });

  it("opens the episode itself on Spotify when it's known", () => {
    expect(podcastApps({ spotifyUrl: "https://open.spotify.com/episode/abc" })[0]!.url).toBe("https://open.spotify.com/episode/abc");
  });
});

describe("the next episode", () => {
  it("is the next weekday morning after the newest one", () => {
    // Monday 14 Dec 2026 → Tuesday; Friday 11 Dec → Monday 14.
    expect(nextEpisodeDay("2026-12-14T07:00:00.000Z", new Date("2026-12-14T20:00:00Z"))).toEqual({
      day: "2026-12-15",
      label: "Terça, 15 de dezembro, de manhã",
    });
    expect(nextEpisodeDay("2026-12-11T07:00:00.000Z", new Date("2026-12-12T10:00:00Z"))!.day).toBe("2026-12-14");
  });

  it("says nothing when that day has passed (the series paused) or the date is unknown", () => {
    expect(nextEpisodeDay("2026-12-01T07:00:00.000Z", new Date("2026-12-14T10:00:00Z"))).toBeNull();
    expect(nextEpisodeDay(null, new Date())).toBeNull();
  });
});

describe("listening progress, in this browser", () => {
  afterEach(() => localStorage.clear());

  it("keeps where the reader stopped, and says how much is left", () => {
    expect(readProgress("ep")).toBeNull();
    saveProgress("ep", 180, 300);
    expect(readProgress("ep")).toEqual({ position: 180, duration: 300 });
    expect(listeningLabel(readProgress("ep"))).toBe("Faltam 2 min");
    expect(isListened(readProgress("ep"))).toBe(false);
  });

  it("counts it as heard near the end, and as nothing in the first seconds", () => {
    saveProgress("ep", 290, 300);
    expect(isListened(readProgress("ep"))).toBe(true);
    expect(listeningLabel(readProgress("ep"))).toBe("Ouvido");
    saveProgress("novo", 3, 300);
    expect(readProgress("novo")).toBeNull();
  });

  it("ignores what it can't read", () => {
    localStorage.setItem("politicando:ouvir:ep", "{nope");
    expect(readProgress("ep")).toBeNull();
    localStorage.setItem("politicando:ouvir:ep", JSON.stringify({ position: "x", duration: 3 }));
    expect(readProgress("ep")).toBeNull();
  });
});

describe("episode dates", () => {
  it("says the day as the designs do, in Lisbon", () => {
    const iso = "2026-12-14T07:00:00.000Z";
    expect(episodeDates(iso)).toEqual({
      long: "Segunda, 14 de dezembro de 2026",
      heading: "Segunda-feira, 14 de dezembro",
      row: "Segunda, 14 dez.",
      short: "14 dez.",
    });
    // Lisbon is on UTC in winter: 23:30Z is still the 11th there.
    expect(episodeDates("2026-12-11T23:30:00.000Z")!.row).toBe("Sexta, 11 dez.");
    expect(episodeDates(null)).toBeNull();
  });
});

describe("listening progress with storage blocked", () => {
  it("reads and keeps nothing, without throwing", () => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    const spies = [
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked),
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked),
    ];
    expect(storedProgress("ep")).toBeNull();
    expect(readProgress("ep")).toBeNull();
    expect(() => saveProgress("ep", 100, 300)).not.toThrow();
    for (const spy of spies) spy.mockRestore();
  });
});

describe("the home play bar's title", () => {
  it("opens the episode's page once it's in our feed, else the episode on Spotify, else isn't a link", () => {
    const spotify = "https://open.spotify.com/episode/3xszzYUUdSodUByQwXH8eZ";
    expect(latestTitleLink({ pagePath: "/podcast/2026-12-15-x", url: spotify })).toEqual({
      href: "/podcast/2026-12-15-x",
      external: false,
    });
    expect(latestTitleLink({ pagePath: null, url: spotify })).toEqual({ href: spotify, external: true });
    expect(latestTitleLink({ pagePath: null, url: null })).toBeNull();
    expect(latestTitleLink(null)).toBeNull();
  });
});

describe("episodes in the blog's search and topics", () => {
  const episode = {
    title: "Bruno Nunes sai do Chega",
    summary: "A reforma da Educação em debate.",
    parties: [{ slug: "chega", acronym: "CH", name: "CHEGA" }],
    topics: [
      { slug: "habitacao", label: "Habitação e urbanismo" },
      { slug: "saude", label: "Saúde" },
    ],
  };

  it("matches every word in its title, summary, topics and parties, accents and case aside", () => {
    expect(episodeMatches(episode, { tag: null, words: [] })).toBe(true);
    expect(episodeMatches(episode, { tag: null, words: ["educacao", "nunes"] })).toBe(true);
    expect(episodeMatches(episode, { tag: null, words: ["urbanismo"] })).toBe(true);
    expect(episodeMatches(episode, { tag: null, words: ["chega"] })).toBe(true);
    expect(episodeMatches(episode, { tag: null, words: ["educacao", "orcamento"] })).toBe(false);
  });

  it("matches a blog tag that names one of its topics or parties", () => {
    expect(episodeMatches(episode, { tag: "saúde", words: [] })).toBe(true);
    expect(episodeMatches(episode, { tag: "Habitação e urbanismo", words: [] })).toBe(true);
    expect(episodeMatches(episode, { tag: "chega", words: [] })).toBe(true);
    expect(episodeMatches(episode, { tag: "ch", words: [] })).toBe(true);
    expect(episodeMatches(episode, { tag: "orçamento", words: [] })).toBe(false);
  });
});
