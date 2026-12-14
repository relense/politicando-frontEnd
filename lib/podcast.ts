import { PODCAST_SHOW_URL } from "@/lib/site";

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
/** Our own feed, for podcast apps. */
export const PODCAST_FEED_URL = "https://api.politicando.pt/podcast.xml";

/** How an episode was made, as on the play bar ("Guião gerado por IA, voz sintética"); null when neither. */
export function episodeAiLabel(ai: { script: boolean; syntheticVoice: boolean; reviewed?: boolean }): string | null {
  if (ai.script && ai.syntheticVoice) return "Guião gerado por IA, voz sintética";
  if (ai.script) return "Guião gerado por IA";
  if (ai.syntheticVoice) return "Voz sintética";
  return null;
}
