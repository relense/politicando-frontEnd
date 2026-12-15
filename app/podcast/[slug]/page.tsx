import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BreadcrumbLd } from "@/components/BreadcrumbLd";
import { PartyChips } from "@/components/PartyChips";
import { ShowNotes } from "@/components/ShowNotes";
import { AppPills } from "@/components/podcast/AppLinks";
import { ChapterList, EpisodePlayer } from "@/components/podcast/EpisodePlayer";
import { ListeningProvider } from "@/components/podcast/Listening";
import { NewToday } from "@/components/podcast/When";
import { getEpisode, type PodcastEpisodeDetail } from "@/lib/api/podcast";
import {
  episodeAiLabel,
  episodeDates,
  episodePath,
  EPISODES_PATH,
  episodeTitle,
  nextEpisodeDay,
  PODCAST_FEED_URL,
  podcastApps,
} from "@/lib/podcast";
import { isCdnImage } from "@/lib/podcastCovers";
import { OG_BASE, absolute, clip, jsonLd, pageTitle } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";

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

const SECTION = "border-b-2 border-ink pb-2 font-mono text-xs font-bold uppercase tracking-widest";

export default async function PodcastEpisodePage({ params }: Props) {
  const episode = await loadEpisode((await params).slug);
  const title = episodeTitle(episode.title);
  const dates = episodeDates(episode.publishedAt);
  const minutes = minutesOf(episode.durationSeconds);
  const label = episodeAiLabel(episode.ai);
  const details = [dates?.long, minutes ? `${minutes} min` : null].filter(Boolean);
  const apps = podcastApps(episode);
  const playable = episode.audioUrl ? { slug: episode.slug, audioUrl: episode.audioUrl, durationSeconds: episode.durationSeconds } : null;
  // When there's no newer episode yet: the morning it's due.
  const upcoming = episode.next ? null : nextEpisodeDay(episode.publishedAt, new Date());
  const crumb = episode.episodeNumber ? `Episódio ${episode.episodeNumber}` : title;

  return (
    <ListeningProvider>
      <article className="mx-auto max-w-4xl">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(episodeLd(episode)) }} />
        <BreadcrumbLd
          items={[
            { name: "Blog", path: "/editorial" },
            { name: "Podcast", path: EPISODES_PATH },
            { name: crumb, path: episodePath(episode.slug) },
          ]}
        />
        <nav aria-label="Caminho" className="mb-4 font-mono text-xs text-muted">
          <Link href="/editorial" className="hover:text-ink hover:underline">
            Blog
          </Link>
          {" / "}
          <Link href={EPISODES_PATH} className="hover:text-ink hover:underline">
            Podcast
          </Link>
          {" / "}
          <span aria-current="page" className="text-ink">
            {crumb}
          </span>
        </nav>

        <section
          aria-labelledby="episodio"
          className="rounded-2xl border border-line bg-[color-mix(in_srgb,#1db954_9%,var(--paper))] p-4 sm:p-6"
        >
          <header className="flex flex-col gap-5 sm:flex-row sm:items-start">
            {episode.imageUrl && (
              <Image
                src={episode.imageUrl}
                unoptimized={isCdnImage(episode.imageUrl)}
                alt=""
                width={160}
                height={160}
                className="size-28 shrink-0 rounded-xl bg-surface object-cover sm:size-40"
              />
            )}
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">
                Podcast{episode.episodeNumber ? ` · Episódio ${episode.episodeNumber}` : ""}
                <NewToday publishedAt={episode.publishedAt} />
              </p>
              <h1 id="episodio" className="mt-2 text-2xl font-bold leading-tight sm:text-4xl">
                {title}
              </h1>
              {details.length > 0 && <p className="mt-2 font-mono text-xs text-muted">{details.join(" · ")}</p>}
              {label && (
                <p className="mt-1 font-mono text-[11px] text-muted">
                  {label}
                  {!episode.ai.reviewed && ", não revisto por uma pessoa."}{" "}
                  <Link href="/sobre#inteligencia-artificial" className="underline underline-offset-2 hover:text-ink">
                    Como usamos IA
                  </Link>
                </p>
              )}
              {(episode.parties.length > 0 || episode.topics.length > 0) && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <PartyChips parties={episode.parties.map((party) => ({ ...party, name: party.acronym }))} />
                  {episode.topics.length > 0 && (
                    <ul aria-label="Temas" className="flex flex-wrap gap-1.5">
                      {episode.topics.map((topic) => (
                        <li
                          key={topic.slug}
                          className="flex h-[30px] items-center rounded-full border border-[var(--chip-line)] px-3 font-mono text-xs"
                        >
                          {topic.label}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </header>

          <div className="mt-5">
            {playable ? (
              <EpisodePlayer episode={playable} title={title} chapters={episode.chapters} />
            ) : (
              <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">
                O áudio deste episódio ainda não está disponível aqui.
              </p>
            )}
          </div>

          <section aria-labelledby="ouvir-na-app" className="mt-5">
            <h2 id="ouvir-na-app" className="mb-2 font-mono text-[11px] font-bold uppercase tracking-widest text-muted">
              Ouvir na tua app
            </h2>
            <AppPills apps={apps} link={{ url: episodePath(episode.slug), title }} />
          </section>
        </section>

        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="min-w-0">
            {playable && episode.chapters.length > 0 && (
              <section aria-labelledby="neste-episodio" className="mb-10">
                <h2 id="neste-episodio" className={SECTION}>
                  Neste episódio
                </h2>
                <div className="mt-2">
                  <ChapterList episode={playable} chapters={episode.chapters} />
                </div>
              </section>
            )}

            {(episode.notes.length > 0 || episode.summary) && (
              <section aria-labelledby="sobre-o-episodio">
                <h2 id="sobre-o-episodio" className={SECTION}>
                  Sobre este episódio
                </h2>
                <div className="mt-2 leading-relaxed">
                  {episode.notes.length > 0 ? <ShowNotes nodes={episode.notes} /> : <p className="my-3">{episode.summary}</p>}
                </div>
              </section>
            )}

            {episode.script.length > 0 && (
              <details className="group mt-6 rounded-xl bg-surface">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 text-sm font-bold">
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true">▤</span> Ler o guião do episódio
                  </span>
                  <span className="font-mono text-xs text-muted group-open:hidden">Abrir</span>
                  <span className="hidden font-mono text-xs text-muted group-open:inline">Fechar</span>
                </summary>
                <div className="border-t border-line px-4 pb-4 text-sm leading-relaxed">
                  <ShowNotes nodes={episode.script} />
                </div>
              </details>
            )}
          </div>

          <aside className="flex flex-col gap-4" aria-label="Mais">
            {episode.related && (
              <section aria-labelledby="ler-mais" className="relative rounded-2xl bg-surface p-4">
                <h2 id="ler-mais" className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted">
                  Ler mais
                </h2>
                <p className="mt-2 font-mono text-[11px] text-link">
                  Artigo{episode.related.readingMinutes ? ` · ${episode.related.readingMinutes} min de leitura` : ""}
                </p>
                <h3 className="mt-1 font-bold leading-snug">
                  <Link href={episode.related.path} className="after:absolute after:inset-0 hover:underline">
                    {episode.related.title}
                  </Link>
                </h3>
                {episode.related.excerpt && <p className="mt-1 text-sm leading-relaxed text-muted">{episode.related.excerpt}</p>}
              </section>
            )}
            <section aria-labelledby="todos-os-dias" className="rounded-2xl border border-line p-4">
              <h2 id="todos-os-dias" className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted">
                Todos os dias úteis
              </h2>
              <p className="mt-2 text-sm leading-relaxed">
                O essencial de ontem, de segunda a sexta, de manhã. Segue o podcast na tua app e recebes cada episódio automaticamente.
              </p>
              <a
                href="#ouvir-na-app"
                className="mt-3 flex items-center justify-center rounded-full bg-ink px-4 py-2 text-center text-xs font-bold text-paper hover:opacity-90"
              >
                Seguir na tua app
              </a>
            </section>
          </aside>
        </div>

        {(episode.previous || episode.next || upcoming) && (
          <nav aria-label="Outros episódios" className="mt-12 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
            {episode.previous ? (
              <Link href={episodePath(episode.previous.slug)} className="rounded-2xl border border-line p-4 hover:bg-surface">
                <span className="block font-mono text-[11px] uppercase tracking-wider text-muted">
                  ← Episódio anterior{episodeShort(episode.previous.slug)}
                </span>
                <span className="mt-1 block font-bold leading-snug">{episodeTitle(episode.previous.title)}</span>
              </Link>
            ) : (
              <span aria-hidden="true" className="hidden sm:block" />
            )}
            {episode.next ? (
              <Link href={episodePath(episode.next.slug)} className="rounded-2xl border border-line p-4 hover:bg-surface">
                <span className="block font-mono text-[11px] uppercase tracking-wider text-muted">Próximo episódio →</span>
                <span className="mt-1 block font-bold leading-snug">{episodeTitle(episode.next.title)}</span>
              </Link>
            ) : (
              upcoming && (
                <div className="rounded-2xl border border-line p-4">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-muted">Próximo episódio →</p>
                  <p className="mt-1 font-bold leading-snug">{upcoming.label}</p>
                  <p className="mt-1 text-xs text-muted">Ainda não saiu. Segue o podcast na tua app para o receberes quando sair.</p>
                </div>
              )
            )}
          </nav>
        )}

        <p className="mt-8 font-mono text-sm">
          <Link href={EPISODES_PATH} className="font-bold underline underline-offset-2 hover:text-link">
            Todos os episódios
          </Link>
        </p>
      </article>
    </ListeningProvider>
  );
}

/** « · 11 dez.», from a slug that starts with its day (2026-12-11-…). */
function episodeShort(slug: string): string {
  const day = /^(\d{4}-\d{2}-\d{2})-/.exec(slug)?.[1];
  const dates = day ? episodeDates(`${day}T12:00:00Z`) : null;
  return dates ? ` · ${dates.short}` : "";
}
