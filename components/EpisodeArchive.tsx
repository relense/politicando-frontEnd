import Image from "next/image";
import Link from "next/link";
import { partyPath } from "@/lib/parties";
import { AppIcons, ShareButton } from "@/components/podcast/AppLinks";
import { ListeningProvider, PlayButton } from "@/components/podcast/Listening";
import { ListeningBar, ListeningLabel } from "@/components/podcast/RowProgress";
import { DayPrefix, NewToday } from "@/components/podcast/When";
import type { PodcastEpisodePage, PodcastFeedEpisode } from "@/lib/api/podcast";
import { episodeAiLabel, episodeDates, episodePath, episodeTitle, podcastApps } from "@/lib/podcast";
import { isCdnImage } from "@/lib/podcastCovers";

const minutesOf = (seconds: number | null) => (seconds ? Math.max(1, Math.round(seconds / 60)) : null);
const playable = (episode: PodcastFeedEpisode) =>
  episode.audioUrl ? { slug: episode.slug, audioUrl: episode.audioUrl, durationSeconds: episode.durationSeconds } : null;
const HEADING = "font-mono text-[11px] font-bold uppercase tracking-widest text-muted";

/**
 * Every episode of our feed, newest first (the blog's Podcasts filter). On the first page the newest is featured; each
 * episode plays right here (our own mp3), and its title opens its page. How far the reader got is kept in this browser.
 */
export function EpisodeArchive({
  archive,
  pageHref,
  className = "",
}: {
  archive: PodcastEpisodePage;
  pageHref: (page: number) => string;
  className?: string;
}) {
  const [featured, ...rest] = archive.page === 1 ? archive.items : [null, ...archive.items];
  const featuredDay = featured ? episodeDates(featured.publishedAt) : null;
  return (
    <ListeningProvider>
      <section aria-labelledby="todos-os-episodios" className={className}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink pb-2">
          <h2 id="todos-os-episodios" className="font-mono text-sm font-bold uppercase tracking-widest">
            Todos os episódios · {archive.total}
          </h2>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span aria-hidden="true">Subscrever em</span>
            <AppIcons apps={podcastApps()} label="Subscrever em" />
          </div>
        </div>

        {featured && (
          <div className="mt-5">
            {featuredDay && (
              <h3 className={HEADING}>
                <DayPrefix publishedAt={featured.publishedAt} />
                {featuredDay.heading}
              </h3>
            )}
            <FeaturedEpisode episode={featured} />
          </div>
        )}

        {rest.length > 0 && (
          <div className="mt-8">
            {archive.page === 1 && <h3 className={HEADING}>Esta semana e antes</h3>}
            <ul className="mt-2 flex flex-col divide-y divide-line">
              {rest.map((episode) => episode && <EpisodeRow key={episode.slug} episode={episode} />)}
            </ul>
          </div>
        )}

        {(archive.page < archive.pages || archive.page > 1) && (
          <nav aria-label="Páginas de episódios" className="mt-6 flex flex-wrap items-center justify-center gap-3 font-mono text-sm">
            {archive.page > 1 && (
              <Link
                prefetch={false}
                href={pageHref(archive.page - 1)}
                rel="prev"
                className="rounded-full border border-line px-5 py-2 font-bold hover:bg-surface"
              >
                ← Episódios mais recentes
              </Link>
            )}
            {archive.page < archive.pages && (
              <Link
                prefetch={false}
                href={pageHref(archive.page + 1)}
                rel="next"
                className="rounded-full border border-line px-5 py-2 font-bold hover:bg-surface"
              >
                Ver episódios anteriores
              </Link>
            )}
          </nav>
        )}
      </section>
    </ListeningProvider>
  );
}

function Cover({ episode, size, behindPlay = false }: { episode: PodcastFeedEpisode; size: "md" | "lg"; behindPlay?: boolean }) {
  const box = size === "lg" ? "size-24 sm:size-32" : "size-20 sm:size-24";
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-xl bg-surface ${box}`}>
      {episode.imageUrl ? (
        <Image
          src={episode.imageUrl}
          unoptimized={isCdnImage(episode.imageUrl)}
          alt=""
          width={96}
          height={96}
          className="size-full object-cover"
        />
      ) : behindPlay ? null : (
        <span aria-hidden="true" className="flex size-full items-center justify-center font-mono text-xl font-bold text-muted">
          ●
        </span>
      )}
      {episode.episodeNumber && (
        <span className="absolute left-1 top-1 rounded bg-black/80 px-1 font-mono text-[10px] font-bold text-white">
          <span className="sr-only">Episódio </span>#{episode.episodeNumber}
        </span>
      )}
    </span>
  );
}

const CHIP = "flex h-6 items-center rounded-full border border-[var(--chip-line)] px-2.5 font-mono text-[11px] font-medium";

/** The parties as plain acronyms (each opening its page), then the topics, on one line: the owner's design. */
function Chips({ episode }: { episode: PodcastFeedEpisode }) {
  if (episode.parties.length === 0 && episode.topics.length === 0) return null;
  return (
    <div className="relative z-10 flex flex-wrap items-center gap-1.5">
      {episode.parties.length > 0 && (
        <ul aria-label="Partidos mencionados" className="flex flex-wrap gap-1.5">
          {episode.parties.map((party) => (
            <li key={party.slug}>
              <Link prefetch={false} href={partyPath(party.slug)} className={`${CHIP} hover:bg-[var(--button)]`}>
                {party.acronym}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {episode.topics.length > 0 && (
        <ul aria-label="Temas" className="flex flex-wrap gap-1.5">
          {episode.topics.map((topic) => (
            <li key={topic.slug} className={`${CHIP} text-muted`}>
              {topic.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The newest episode, featured: on the Podcasts filter and on top of the blog's «Tudo». */
export function FeaturedEpisode({ episode, headingLevel = 4 }: { episode: PodcastFeedEpisode; headingLevel?: 3 | 4 }) {
  const Heading = headingLevel === 3 ? "h3" : "h4";
  const minutes = minutesOf(episode.durationSeconds);
  const label = episodeAiLabel(episode.ai);
  const play = playable(episode);
  const title = episodeTitle(episode.title);
  return (
    <article className="relative mt-2 rounded-2xl border border-line bg-[color-mix(in_srgb,#1db954_9%,var(--paper))] p-4 sm:p-5">
      <div className="flex gap-4">
        <Cover episode={episode} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
            <NewToday publishedAt={episode.publishedAt} />
            {[minutes ? `${minutes} min` : null, label].filter(Boolean).join(" · ")}
            <ListeningLabel slug={episode.slug} />
          </p>
          <Heading className="mt-1 text-xl font-bold leading-snug sm:text-2xl">
            <Link href={episodePath(episode.slug)} className="after:absolute after:inset-0 hover:underline">
              {title}
            </Link>
          </Heading>
          {episode.summary && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{episode.summary}</p>}
        </div>
        {play && (
          <div className="relative z-10 hidden self-center sm:block">
            <PlayButton episode={play} title={title} size="lg" />
          </div>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3">
        <Chips episode={episode} />
        <div className="relative z-10 ml-auto flex items-center gap-2 text-xs text-muted">
          {play && (
            <span className="sm:hidden">
              <PlayButton episode={play} title={title} size="md" />
            </span>
          )}
          <span aria-hidden="true">Ouvir em</span>
          <AppIcons apps={podcastApps(episode)} label={`Ouvir em: ${title}`} />
        </div>
      </div>
    </article>
  );
}

/** One episode as a row: here, and among the blog's posts in «Tudo», where `labelled` says it's a podcast. */
export function EpisodeRow({ episode, labelled = false }: { episode: PodcastFeedEpisode; labelled?: boolean }) {
  const minutes = minutesOf(episode.durationSeconds);
  const play = playable(episode);
  const title = episodeTitle(episode.title);
  const day = episodeDates(episode.publishedAt)?.row;
  const Heading = labelled ? "h3" : "h4";
  return (
    <li className="relative py-4">
      <div className="flex gap-4">
        <span className="relative shrink-0 self-start">
          <Cover episode={episode} size="md" behindPlay={Boolean(play)} />
          {play && (
            <span className="absolute bottom-1.5 right-1.5 z-10">
              <PlayButton episode={play} title={title} size="xs" className="bg-black text-white" />
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-muted">
            {labelled && (
              <span className="mr-0.5 inline-flex items-center gap-1.5 rounded bg-[color-mix(in_srgb,var(--stage-president)_16%,transparent)] px-1.5 py-0.5 font-bold text-[color:var(--stage-president)]">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--stage-president)]" />
                Podcast{episode.episodeNumber ? ` · Episódio ${episode.episodeNumber}` : ""}
              </span>
            )}
            {[labelled ? null : day, minutes ? `${minutes} min` : null].filter(Boolean).join(" · ")}
            <ListeningLabel slug={episode.slug} />
          </p>
          <Heading className="mt-0.5 font-bold leading-snug">
            <Link href={episodePath(episode.slug)} className="after:absolute after:inset-0 hover:underline">
              {title}
            </Link>
          </Heading>
          {episode.summary && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted">{episode.summary}</p>}
          <ListeningBar slug={episode.slug} episode={play} title={title} />
        </div>
      </div>
      {/* The chips and where to listen use the whole row, from under the cover. */}
      <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
        <Chips episode={episode} />
        <div className="relative z-10 ml-auto flex items-center gap-1.5">
          <AppIcons apps={podcastApps(episode)} label={`Ouvir em: ${title}`} />
          <ShareButton url={episodePath(episode.slug)} title={title} />
        </div>
      </div>
    </li>
  );
}
