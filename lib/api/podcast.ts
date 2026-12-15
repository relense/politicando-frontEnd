import { z } from "zod";
import { ApiError, hourly, request } from "@/lib/api/client";
import { safeHttpUrl } from "@/lib/api/mappers";
import { episodePath, podcastFromUrl } from "@/lib/podcast";
import { PODCAST_SHOW_URL } from "@/lib/site";
import { isAllowedCover } from "@/lib/podcastCovers";
import { parseShowNotes, type ShowNode } from "@/lib/showNotes";
import { decodeEntities } from "#decode-entities";
import { editorialPath } from "@/lib/editorial";

/** The newest episode, for the player-style bar: shown without loading anything from Spotify in the reader's browser. */
export type PodcastEpisode = {
  title: string;
  publishedAt: string | null;
  durationSeconds: number | null;
  /** Through our image optimiser only (next.config.ts), so the reader's browser never fetches it from elsewhere. */
  imageUrl: string | null;
  /** The episode on Spotify ("Abrir no Spotify"); null opens the show. */
  url: string | null;
  /** This episode's own player; null plays the show, which starts on its newest episode. */
  embedUrl: string | null;
  /** Its page on the site (/podcast/[slug]), once the API sends the slug with the newest episode; else null. */
  pagePath: string | null;
};

// GET /podcast/latest (backend docs/podcast-api.md): read hourly from Spotify's show page. 404 until the first read.
// episodeNumber is always null (Spotify doesn't number episodes), so it isn't read.
const latestSchema = z.object({
  title: z.string().min(1),
  publishedAt: z.string().nullable().optional(),
  durationSeconds: z.number().positive().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  spotifyUrl: z.string().nullable().optional(),
  /** Its page on the site, when the API sends it (asked of the backend); tolerated when absent or malformed. */
  slug: z.string().nullish().catch(null),
});

// Spotify's public oEmbed for the show: the newest episode's title and cover, while the API has none.
const oembedSchema = z.object({ title: z.string().min(1), thumbnail_url: z.string().optional() });

export async function getLatestEpisode(): Promise<PodcastEpisode | null> {
  try {
    // Five minutes, not an hour: the API already reads Spotify hourly, and this is one cheap read.
    const latest = await request("/podcast/latest", latestSchema, { next: { revalidate: 300 } });
    // Only Spotify links: anything else is dropped (the box then opens and plays the show).
    const episode = podcastFromUrl(latest.spotifyUrl);
    return {
      title: latest.title.trim(),
      publishedAt: latest.publishedAt ?? null,
      durationSeconds: latest.durationSeconds ?? null,
      imageUrl: safeHttpUrl(latest.imageUrl),
      url: episode?.url ?? null,
      embedUrl: episode?.embedUrl ?? null,
      pagePath: latest.slug && isEpisodeSlug(latest.slug) ? episodePath(latest.slug) : null,
    };
  } catch (error) {
    // None read yet or not deployed (404), or failing: Spotify's own summary of the show instead.
    if (!(error instanceof ApiError)) throw error;
  }
  try {
    const response = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(PODCAST_SHOW_URL)}`, {
      ...hourly,
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const parsed = oembedSchema.safeParse(await response.json());
    if (!parsed.success) return null;
    return {
      title: parsed.data.title.trim(),
      publishedAt: null,
      durationSeconds: null,
      imageUrl: safeHttpUrl(parsed.data.thumbnail_url),
      url: null,
      embedUrl: null,
      pagePath: null,
    };
  } catch {
    return null;
  }
}

// GET /podcast?limit= (backend docs/podcast-api.md): newest first, the newest included. Each episode read on its own,
// so one malformed item doesn't empty the list.
const listSchema = z.object({ episodes: z.array(z.unknown()).catch([]) });
const listedSchema = z.object({
  title: z.string().min(1),
  publishedAt: z.string().nullable().optional(),
  durationSeconds: z.number().positive().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
});

/** The episodes before the newest one (the box above shows that), up to 10. Empty when there are none or the API fails. */
export async function getEarlierEpisodes(): Promise<PodcastEpisode[]> {
  try {
    // The first is the newest, whatever its shape: the box above shows it.
    return (await listEpisodes(11, 1)).slice(0, 10);
  } catch (error) {
    if (error instanceof ApiError) return [];
    throw error;
  }
}

/**
 * Episodes newest first, up to 50 (the API's most). `q`: only those whose title has the words, across every episode
 * (2–200 characters; backend docs/podcast-api.md). Throws when the API fails.
 */
export async function getEpisodes(limit = 50, q?: string): Promise<PodcastEpisode[]> {
  return listEpisodes(limit, 0, q);
}

async function listEpisodes(limit: number, skip: number, q?: string): Promise<PodcastEpisode[]> {
  const query = q ? `&q=${encodeURIComponent(q)}` : "";
  const answer = await request(`/podcast?limit=${limit}${query}`, listSchema, { next: { revalidate: 300 } });
  return answer.episodes.slice(skip).flatMap((item): PodcastEpisode[] => {
    const parsed = listedSchema.safeParse(item);
    if (!parsed.success) return [];
    // Only Spotify's own episode links: each row plays that episode.
    const link = podcastFromUrl(parsed.data.url);
    if (link?.kind !== "episode") return [];
    return [
      {
        title: parsed.data.title.trim(),
        publishedAt: parsed.data.publishedAt ?? null,
        durationSeconds: parsed.data.durationSeconds ?? null,
        imageUrl: safeHttpUrl(parsed.data.imageUrl),
        url: link.url,
        embedUrl: link.embedUrl,
        pagePath: null,
      },
    ];
  });
}

/**
 * An episode of our own feed (GET /podcast/episodes, backend docs/podcast-api.md), with a page of its own on the site
 * (/podcast/[slug]). Its slug never changes once it's out.
 */
export type PodcastFeedEpisode = {
  slug: string;
  /** The episode page's full address, as the feed links to it; null when the API's isn't a web address. */
  url: string | null;
  title: string;
  /** Plain text, up to ~300 characters. */
  summary: string;
  publishedAt: string | null;
  durationSeconds: number | null;
  episodeNumber: number | null;
  /** Our CDN's copy, or Spotify's for a day; null from anywhere else. */
  imageUrl: string | null;
  audioUrl: string | null;
  audioBytes: number | null;
  /** This episode on Spotify, once the API sends it; never the show. */
  spotifyUrl: string | null;
  /** How it was made: script by AI, synthetic voice, reviewed by a person. AI and synthetic unless the API says not. */
  ai: { script: boolean; syntheticVoice: boolean; reviewed: boolean };
  /** The parties and subjects it covers, as chips; [] when none. `name` as on GET /parties (e.g. "CHEGA"). */
  parties: { slug: string; acronym: string; name: string | null }[];
  topics: { slug: string; label: string }[];
  /** Its parts, in order from 0 (seconds); [] when the API sends none. */
  chapters: { start: number; title: string }[];
};

export type PodcastEpisodeDetail = PodcastFeedEpisode & {
  /** The show notes, cleaned (lib/showNotes.ts). */
  notes: ShowNode[];
  /** The episode's script, cleaned the same way; [] when there is none. */
  script: ShowNode[];
  /** A blog post about its main story, for «Ler mais». */
  related: { path: string; title: string; excerpt: string | null; readingMinutes: number | null } | null;
  /** The one before (older) and after (newer), for the navigation. */
  previous: { slug: string; title: string } | null;
  next: { slug: string; title: string } | null;
};

export type PodcastEpisodePage = { items: PodcastFeedEpisode[]; total: number; page: number; pages: number };

/** Dates and words, as in 2026-12-14-bruno-nunes-sai-do-chega: nothing that could leave the /podcast/ path. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isEpisodeSlug = (value: string) => value.length <= 200 && SLUG.test(value);

const feedEpisodeSchema = z.object({
  slug: z.string().refine(isEpisodeSlug),
  url: z.string().nullish().catch(null),
  title: z.string().trim().min(1),
  summary: z.string().nullish().catch(null),
  publishedAt: z.string().nullish().catch(null),
  durationSeconds: z.number().positive().nullish().catch(null),
  episodeNumber: z.number().int().positive().nullish().catch(null),
  imageUrl: z.string().nullish().catch(null),
  audioUrl: z.string().nullish().catch(null),
  audioBytes: z.number().positive().nullish().catch(null),
  spotifyUrl: z.string().nullish().catch(null),
  aiGenerated: z.boolean().nullish().catch(null),
  syntheticVoice: z.boolean().nullish().catch(null),
  humanReviewed: z.boolean().nullish().catch(null),
  parties: z.array(z.unknown()).catch([]).nullish(),
  topics: z.array(z.unknown()).catch([]).nullish(),
  chapters: z.array(z.unknown()).catch([]).nullish(),
});

const partySchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  acronym: z.string().trim().min(1),
  name: z
    .string()
    .trim()
    .min(1)
    .nullish()
    .catch(null)
    .transform((name) => name ?? null),
});
const topicSchema = z.object({ slug: z.string().regex(/^[a-z0-9-]+$/), label: z.string().trim().min(1) });
const chapterSchema = z.object({ start: z.number().nonnegative(), title: z.string().trim().min(1) });
/** Each item on its own: a malformed one is left out, not the whole list. */
const each = <T>(items: unknown[] | null | undefined, schema: z.ZodType<T>): T[] =>
  (items ?? []).flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });

const neighbourSchema = z
  .object({ slug: z.string().refine(isEpisodeSlug), title: z.string().trim().min(1) })
  .nullish()
  .catch(null)
  .transform((value) => value ?? null);

const relatedSchema = z
  .object({
    kind: z.literal("editorial"),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    title: z.string().trim().min(1),
    excerpt: z.string().nullish().catch(null),
    readingMinutes: z.number().positive().nullish().catch(null),
  })
  .nullish()
  .catch(null);

const detailSchema = z.object({
  descriptionHtml: z.string().nullish().catch(null),
  scriptHtml: z.string().nullish().catch(null),
  related: relatedSchema,
  previous: neighbourSchema,
  next: neighbourSchema,
});

const pageSchema = z.object({
  items: z.array(z.unknown()).catch([]),
  total: z.number().int().nonnegative().catch(0),
  page: z.number().int().positive().catch(1),
  limit: z.number().int().positive().catch(20),
});

const plain = (value: string) =>
  decodeEntities(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** One episode; null when it has no safe slug or no title. */
export function mapEpisode(value: unknown): PodcastFeedEpisode | null {
  const parsed = feedEpisodeSchema.safeParse(value);
  if (!parsed.success) return null;
  const episode = parsed.data;
  const spotify = podcastFromUrl(episode.spotifyUrl);
  return {
    slug: episode.slug,
    url: safeHttpUrl(episode.url),
    title: episode.title,
    summary: plain(episode.summary ?? ""),
    publishedAt: episode.publishedAt ?? null,
    durationSeconds: episode.durationSeconds ?? null,
    episodeNumber: episode.episodeNumber ?? null,
    imageUrl: isAllowedCover(episode.imageUrl ?? null) ? episode.imageUrl! : null,
    audioUrl: episode.audioUrl?.startsWith("https://") ? safeHttpUrl(episode.audioUrl) : null,
    audioBytes: episode.audioBytes ?? null,
    spotifyUrl: spotify?.kind === "episode" ? spotify.url : null,
    ai: { script: episode.aiGenerated ?? true, syntheticVoice: episode.syntheticVoice ?? true, reviewed: episode.humanReviewed ?? false },
    parties: each(episode.parties, partySchema),
    topics: each(episode.topics, topicSchema),
    chapters: each(episode.chapters, chapterSchema).sort((a, b) => a.start - b.start),
  };
}

export const EPISODES_PER_PAGE = 20;

/** A page of episodes, newest first; null when the API doesn't have the list yet or fails (the blog then shows Spotify's). */
export async function getEpisodePage(page: number): Promise<PodcastEpisodePage | null> {
  try {
    const answer = await request(`/podcast/episodes?page=${page}&limit=${EPISODES_PER_PAGE}`, pageSchema, { next: { revalidate: 300 } });
    const items = answer.items.flatMap((item) => mapEpisode(item) ?? []);
    return { items, total: answer.total, page: answer.page, pages: Math.max(1, Math.ceil(answer.total / answer.limit)) };
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}

/** Our feed's newest episode with its mp3, for the podcast box to play here; null with none (or the API down). */
export async function getNewestEpisode(): Promise<PodcastFeedEpisode | null> {
  return (await getEpisodePage(1))?.items.find((episode) => episode.audioUrl) ?? null;
}

/** One episode with its show notes; null when there is none (404) or the slug can't be one. Throws when the API fails. */
export async function getEpisode(slug: string): Promise<PodcastEpisodeDetail | null> {
  if (!isEpisodeSlug(slug)) return null;
  try {
    const raw = await request(`/podcast/episodes/${slug}`, z.unknown(), { next: { revalidate: 300 } });
    const episode = mapEpisode(raw);
    const detail = detailSchema.safeParse(raw);
    if (!episode || !detail.success) return null;
    return {
      ...episode,
      notes: parseShowNotes(detail.data.descriptionHtml ?? ""),
      script: parseShowNotes(detail.data.scriptHtml ?? ""),
      related: detail.data.related
        ? {
            path: editorialPath(detail.data.related.slug),
            title: plain(detail.data.related.title),
            excerpt: detail.data.related.excerpt ? plain(detail.data.related.excerpt) : null,
            readingMinutes: detail.data.related.readingMinutes ?? null,
          }
        : null,
      previous: detail.data.previous,
      next: detail.data.next,
    };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}
