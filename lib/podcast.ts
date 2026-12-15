import { PODCAST_APPS, PODCAST_SHOW_URL } from "@/lib/site";
import { fold, lisbonDay } from "@/lib/format";

/**
 * Our podcast on Spotify. The box points at the show (lib/site.ts), which never changes: Spotify's player starts on
 * the newest episode, so each new episode appears on the site by itself, with nothing to update here.
 */

export type Podcast = {
  kind: "show" | "episode";
  /** The page on Spotify; on a phone with the app, it opens in the app. */
  url: string;
  /** The player for an iframe. */
  embedUrl: string;
};

/** A Spotify show or episode link (as "Share" copies it, ?si=… included) as the page and player addresses; else null. */
export function podcastFromUrl(value: string | null | undefined): Podcast | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== "open.spotify.com") return null;
  // /show/ID, /episode/ID, also with a language prefix (/intl-pt/show/ID) or already as /embed/…
  const match = url.pathname.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(show|episode)\/([A-Za-z0-9]{10,40})\/?$/);
  if (!match) return null;
  const [, kind, id] = match as unknown as [string, "show" | "episode", string];
  return {
    kind,
    url: `https://open.spotify.com/${kind}/${id}`,
    embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`,
  };
}

export const getPodcast = () => podcastFromUrl(PODCAST_SHOW_URL);

/** An episode's title without the date Spotify's titles start with ("19 nov. · …"): the box says the date apart. */
export function episodeTitle(title: string): string {
  const rest = title.replace(/^\d{1,2} [a-zç]{3,4}\.? · /i, "");
  return rest.trim() ? rest : title;
}

/** An episode's page on the site (the feed links to it). */
export const episodePath = (slug: string) => `/podcast/${slug}`;
/** Every episode: the blog's Podcasts filter (/podcast leads there too). */
export const EPISODES_PATH = "/editorial?tipo=podcast";

type Searchable = {
  title: string;
  summary: string;
  parties: { slug: string; acronym: string; name: string | null }[];
  topics: { slug: string; label: string }[];
};

/**
 * An episode among the blog's posts: the search's words (already folded) are all in its title, summary, topics or
 * parties; a blog tag names one of its topics or parties.
 */
export function episodeMatches(episode: Searchable, { tag, words }: { tag: string | null; words: string[] }): boolean {
  if (tag) {
    const wanted = fold(tag);
    const named = [
      ...episode.topics.flatMap((topic) => [topic.slug, topic.label]),
      ...episode.parties.flatMap((party) => [party.slug, party.acronym, party.name ?? ""]),
    ];
    if (!named.some((name) => name && fold(name) === wanted)) return false;
  }
  const text = fold(
    [
      episode.title,
      episode.summary,
      ...episode.topics.map((topic) => topic.label),
      ...episode.parties.flatMap((party) => [party.acronym, party.name ?? ""]),
    ].join(" "),
  );
  return words.every((word) => text.includes(word));
}

/**
 * Where the home play bar's title goes: the episode's page once it's in our feed (`slug` on GET /podcast/latest), until
 * then the episode on Spotify (`url`, Spotify links only), else nowhere.
 */
export function latestTitleLink(
  episode: { pagePath: string | null; url: string | null } | null,
): { href: string; external: boolean } | null {
  if (episode?.pagePath) return { href: episode.pagePath, external: false };
  if (episode?.url) return { href: episode.url, external: true };
  return null;
}

export { PODCAST_FEED_URL } from "@/lib/site";

/** How an episode was made, as on the play bar ("Guião gerado por IA, voz sintética"); null when neither. */
export function episodeAiLabel(ai: { script: boolean; syntheticVoice: boolean; reviewed?: boolean }): string | null {
  if (ai.script && ai.syntheticVoice) return "Guião gerado por IA, voz sintética";
  if (ai.script) return "Guião gerado por IA";
  if (ai.syntheticVoice) return "Voz sintética";
  return null;
}

/** The apps the show is on (lib/site.ts), each opening the show; Spotify opens the episode itself when it's known. */
export function podcastApps(episode?: { spotifyUrl: string | null }): { key: string; name: string; url: string }[] {
  return PODCAST_APPS.flatMap((app) => {
    const url = app.key === "spotify" ? (episode?.spotifyUrl ?? app.url) : app.url;
    return url ? [{ key: app.key, name: app.name, url }] : [];
  });
}

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MONTH_NAMES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/**
 * When the next episode comes out: the weekday morning after the newest (it's out Monday to Friday). Holidays aren't
 * known, so it may be a day early on one. Null when that day has already passed (a pause) or the date is unknown.
 */
export function nextEpisodeDay(latestPublishedAt: string | null, now: Date): { day: string; label: string } | null {
  const latest = lisbonDay(latestPublishedAt);
  if (!latest) return null;
  const [year, month, day] = latest.split("-").map(Number) as [number, number, number];
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  while (next.getUTCDay() === 0 || next.getUTCDay() === 6) next.setUTCDate(next.getUTCDate() + 1);
  const iso = next.toISOString().slice(0, 10);
  if (iso < lisbonDay(now.toISOString())!) return null;
  return { day: iso, label: `${WEEKDAYS[next.getUTCDay()]}, ${next.getUTCDate()} de ${MONTH_NAMES[next.getUTCMonth()]}, de manhã` };
}

const SHORT_MONTHS = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

/** An episode's day, in Lisbon, as the pages say it: the hero, the list's day heading, its rows, and the neighbours. */
export function episodeDates(publishedAt: string | null): { long: string; heading: string; row: string; short: string } | null {
  const day = lisbonDay(publishedAt);
  if (!day) return null;
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, date)).getUTCDay()]!;
  const full = weekday === "Sábado" || weekday === "Domingo" ? weekday : `${weekday}-feira`;
  return {
    long: `${weekday}, ${date} de ${MONTH_NAMES[month - 1]} de ${year}`,
    heading: `${full}, ${date} de ${MONTH_NAMES[month - 1]}`,
    row: `${weekday}, ${date} ${SHORT_MONTHS[month - 1]}`,
    short: `${date} ${SHORT_MONTHS[month - 1]}`,
  };
}
