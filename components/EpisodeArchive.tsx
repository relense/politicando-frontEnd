import Image from "next/image";
import Link from "next/link";
import type { PodcastEpisodePage } from "@/lib/api/podcast";
import { formatLongDate } from "@/lib/format";
import { episodeAiLabel, episodePath, episodeTitle, PODCAST_FEED_URL } from "@/lib/podcast";
import { isCdnImage } from "@/lib/podcastCovers";
import { PODCAST_SHOW_URL } from "@/lib/site";

/**
 * Every episode of our feed, newest first, one page at a time (the blog's Podcasts filter): each opens its own page,
 * with the player and the show notes. Subscribing (RSS) and Spotify are at the top.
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
  return (
    <section aria-labelledby="todos-os-episodios" className={className}>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink pb-2">
        <h2 id="todos-os-episodios" className="font-mono text-sm font-bold uppercase tracking-widest">
          Todos os episódios <span className="font-normal text-muted">· {archive.total}</span>
        </h2>
        <p className="flex flex-wrap gap-2 font-mono text-xs">
          <a
            href={PODCAST_FEED_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-line px-3 py-1 font-bold hover:bg-surface"
          >
            Subscrever (RSS) ↗<span className="sr-only"> (abre num novo separador)</span>
          </a>
          <a
            href={PODCAST_SHOW_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-line px-3 py-1 font-bold hover:bg-surface"
          >
            Spotify ↗<span className="sr-only"> (abre a app ou um novo separador)</span>
          </a>
        </p>
      </div>

      <ul className="flex flex-col divide-y divide-line">
        {archive.items.map((episode) => {
          const minutes = episode.durationSeconds ? Math.max(1, Math.round(episode.durationSeconds / 60)) : null;
          const details = [formatLongDate(episode.publishedAt), minutes ? `${minutes} min` : null, episodeAiLabel(episode.ai)].filter(
            Boolean,
          );
          return (
            <li key={episode.slug} className="relative flex gap-4 py-4">
              {episode.imageUrl ? (
                <Image
                  src={episode.imageUrl}
                  unoptimized={isCdnImage(episode.imageUrl)}
                  alt=""
                  width={72}
                  height={72}
                  className="size-16 shrink-0 rounded-lg bg-surface object-cover sm:size-[72px]"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-surface font-mono text-xl font-bold text-muted sm:size-[72px]"
                >
                  ●
                </span>
              )}
              <div className="min-w-0">
                <h3 className="font-bold leading-snug">
                  {/* The whole row opens the episode. */}
                  <Link href={episodePath(episode.slug)} className="after:absolute after:inset-0 hover:underline">
                    {episodeTitle(episode.title)}
                  </Link>
                </h3>
                {details.length > 0 && <p className="mt-0.5 font-mono text-[11px] text-muted">{details.join(" · ")}</p>}
                {episode.summary && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted">{episode.summary}</p>}
              </div>
            </li>
          );
        })}
      </ul>

      {archive.pages > 1 && (
        <nav aria-label="Páginas de episódios" className="mt-4 flex items-center justify-between font-mono text-sm">
          {archive.page > 1 ? (
            <Link prefetch={false} href={pageHref(archive.page - 1)} rel="prev" className="text-link underline">
              ← Mais recentes
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">
            Página {archive.page} de {archive.pages}
          </span>
          {archive.page < archive.pages ? (
            <Link prefetch={false} href={pageHref(archive.page + 1)} rel="next" className="text-link underline">
              Mais antigos →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </section>
  );
}
