import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BreadcrumbLd } from "@/components/BreadcrumbLd";
import { ShowNotes } from "@/components/ShowNotes";
import { getEpisode, type PodcastEpisodeDetail } from "@/lib/api/podcast";
import { formatLongDate } from "@/lib/format";
import { episodeAiLabel, episodePath, EPISODES_PATH, episodeTitle, PODCAST_FEED_URL } from "@/lib/podcast";
import { isCdnImage } from "@/lib/podcastCovers";
import { OG_BASE, absolute, clip, jsonLd, pageTitle } from "@/lib/seo";
import { PODCAST_SHOW_URL, SITE_NAME } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

/** One request per page, shared by the metadata and the page. */
const loadEpisode = cache(async (slug: string) => {
  const episode = await getEpisode(slug);
  if (!episode) notFound();
  return episode;
});

/** An episode never changes once it's out; a new one is drawn on its first visit (the API pings the "podcast" tag). */
export const revalidate = 300;
export const generateStaticParams = async () => [];

/** The address the feed links to, when it is this page's; else this page's own path. */
const canonicalOf = (episode: PodcastEpisodeDetail) =>
  episode.url && new URL(episode.url).pathname === episodePath(episode.slug) ? episode.url : episodePath(episode.slug);

const describe = (episode: PodcastEpisodeDetail) => clip(episode.summary || episode.title);
const minutesOf = (seconds: number | null) => (seconds ? Math.max(1, Math.round(seconds / 60)) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const episode = await loadEpisode((await params).slug);
  const title = episodeTitle(episode.title);
  const description = describe(episode);
  const canonical = canonicalOf(episode);
  return {
    title: pageTitle(`${title} · Podcast`, title),
    description,
    alternates: { canonical },
    openGraph: {
      ...OG_BASE,
      type: "article",
      title,
      description,
      url: canonical,
      publishedTime: episode.publishedAt ?? undefined,
      images: episode.imageUrl ? [episode.imageUrl] : undefined,
      audio: episode.audioUrl ? [{ url: episode.audioUrl, type: "audio/mpeg" }] : undefined,
    },
  };
}

/** Structured data for search engines: a PodcastEpisode of our series, with its audio. */
function episodeLd(episode: PodcastEpisodeDetail) {
  const seconds = episode.durationSeconds ? Math.round(episode.durationSeconds) : null;
  return {
    "@context": "https://schema.org",
    "@type": "PodcastEpisode",
    name: episodeTitle(episode.title),
    description: describe(episode),
    url: absolute(canonicalOf(episode)),
    datePublished: episode.publishedAt ?? undefined,
    episodeNumber: episode.episodeNumber ?? undefined,
    image: episode.imageUrl ?? undefined,
    timeRequired: seconds ? `PT${Math.floor(seconds / 60)}M${seconds % 60}S` : undefined,
    associatedMedia: episode.audioUrl
      ? { "@type": "MediaObject", contentUrl: episode.audioUrl, encodingFormat: "audio/mpeg", contentSize: episode.audioBytes ?? undefined }
      : undefined,
    partOfSeries: { "@type": "PodcastSeries", name: `${SITE_NAME} · Podcast`, url: absolute(EPISODES_PATH), webFeed: PODCAST_FEED_URL },
  };
}

export default async function PodcastEpisodePage({ params }: Props) {
  const episode = await loadEpisode((await params).slug);
  const title = episodeTitle(episode.title);
  const date = formatLongDate(episode.publishedAt);
  const minutes = minutesOf(episode.durationSeconds);
  const label = episodeAiLabel(episode.ai);
  const details = [date, minutes ? `${minutes} min` : null].filter(Boolean).join(" · ");

  return (
    <article className="mx-auto max-w-3xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(episodeLd(episode)) }} />
      <BreadcrumbLd
        items={[
          { name: "Blog", path: "/editorial" },
          { name: "Podcast", path: EPISODES_PATH },
          { name: title, path: episodePath(episode.slug) },
        ]}
      />
      <nav aria-label="Caminho" className="mb-6 font-mono text-xs text-muted">
        <Link href="/editorial" className="hover:text-ink hover:underline">
          Blog
        </Link>
        {" / "}
        <Link href={EPISODES_PATH} className="hover:text-ink hover:underline">
          Podcast
        </Link>
      </nav>

      <header className="flex flex-col gap-5 sm:flex-row sm:items-start">
        {episode.imageUrl && (
          <Image
            src={episode.imageUrl}
            unoptimized={isCdnImage(episode.imageUrl)}
            alt=""
            width={160}
            height={160}
            className="size-32 shrink-0 rounded-xl bg-surface object-cover sm:size-40"
          />
        )}
        <div className="min-w-0">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">
            Podcast{episode.episodeNumber ? ` · Episódio ${episode.episodeNumber}` : ""}
          </p>
          <h1 className="mt-2 text-3xl font-bold leading-tight sm:text-4xl">{title}</h1>
          {details && <p className="mt-2 font-mono text-sm text-muted">{details}</p>}
          {label && (
            <p className="mt-1 font-mono text-[11px] text-muted">
              {label}
              {!episode.ai.reviewed && ". Não foi revisto por uma pessoa."}{" "}
              <Link href="/sobre#inteligencia-artificial" className="underline underline-offset-2 hover:text-ink">
                Como usamos IA
              </Link>
            </p>
          )}
        </div>
      </header>

      <section aria-label="Ouvir" className="mt-6">
        {episode.audioUrl ? (
          // Our CDN's mp3, which answers byte ranges, so the reader can skip ahead. Nothing loads before ▶.
          <audio controls preload="none" src={episode.audioUrl} className="w-full">
            <a href={episode.audioUrl}>Descarregar o episódio (mp3)</a>
          </audio>
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
            O áudio deste episódio ainda não está disponível aqui.
          </p>
        )}
        <p className="mt-3 flex flex-wrap gap-3 font-mono text-sm">
          <a
            href={episode.spotifyUrl ?? PODCAST_SHOW_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-ink px-4 py-2 font-bold hover:bg-surface"
          >
            Ouvir no Spotify ↗<span className="sr-only"> (abre a app ou um novo separador)</span>
          </a>
          <a
            href={PODCAST_FEED_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-line px-4 py-2 font-bold hover:bg-surface"
          >
            Subscrever (RSS) ↗<span className="sr-only"> (abre num novo separador)</span>
          </a>
        </p>
      </section>

      {episode.notes.length > 0 ? (
        <section aria-labelledby="sobre-o-episodio" className="mt-10">
          <h2 id="sobre-o-episodio" className="border-b-2 border-ink pb-2 font-mono text-sm font-bold uppercase tracking-widest">
            Sobre este episódio
          </h2>
          <div className="mt-2 leading-relaxed">
            <ShowNotes nodes={episode.notes} />
          </div>
        </section>
      ) : (
        episode.summary && <p className="mt-10 leading-relaxed">{episode.summary}</p>
      )}

      {(episode.previous || episode.next) && (
        <nav aria-label="Outros episódios" className="mt-12 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
          {episode.previous ? (
            <Link href={episodePath(episode.previous.slug)} className="rounded-2xl border border-line p-4 hover:bg-surface">
              <span className="block font-mono text-xs uppercase tracking-wider text-muted">← Episódio anterior</span>
              <span className="mt-1 block font-bold leading-snug">{episodeTitle(episode.previous.title)}</span>
            </Link>
          ) : (
            <span aria-hidden="true" className="hidden sm:block" />
          )}
          {episode.next && (
            <Link href={episodePath(episode.next.slug)} className="rounded-2xl border border-line p-4 text-right hover:bg-surface">
              <span className="block font-mono text-xs uppercase tracking-wider text-muted">Episódio seguinte →</span>
              <span className="mt-1 block font-bold leading-snug">{episodeTitle(episode.next.title)}</span>
            </Link>
          )}
        </nav>
      )}

      <p className="mt-8 font-mono text-sm">
        <Link href={EPISODES_PATH} className="font-bold underline underline-offset-2 hover:text-link">
          Todos os episódios
        </Link>
      </p>
    </article>
  );
}
