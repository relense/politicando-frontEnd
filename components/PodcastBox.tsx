"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { PodcastEpisode, PodcastFeedEpisode } from "@/lib/api/podcast";
import { AppIcons } from "@/components/podcast/AppLinks";
import { CardPlayer } from "@/components/podcast/CardPlayer";
import { EpisodePlayer } from "@/components/podcast/EpisodePlayer";
import { ListeningProvider } from "@/components/podcast/Listening";
import { ListeningLabel } from "@/components/podcast/RowProgress";
import { embedsAllowed, setEmbedsAllowed, subscribeEmbeds } from "@/lib/consent";
import { EPISODES_PATH, episodePath, episodeTitle, latestTitleLink, podcastApps, type Podcast } from "@/lib/podcast";
import { umamiEvent } from "@/lib/analytics";
import { isAllowedCover, isCdnImage } from "@/lib/podcastCovers";
import { lisbonDay, lisbonDayFrom } from "@/lib/format";

type Props = {
  podcast: Podcast;
  /** The newest episode, from our server; without it the bar says just "Episódio mais recente" and plays the show. */
  episode: PodcastEpisode | null;
  headingId?: string;
  className?: string;
  /** Wider layout, for the bottom of the blog: the text beside the player instead of above it. */
  wide?: boolean;
  /** Our feed's newest episode: with its mp3, the box plays it right here (our player); Spotify is one of the apps. */
  own?: PodcastFeedEpisode | null;
};

/** Spotify's compact player. */
const PLAYER_HEIGHT = 152;

/**
 * Our podcast. Until the reader presses play, the bar only looks like Spotify's player: the episode, its cover and
 * length come from our server, so nothing is loaded from Spotify and it sets no cookies. Pressing ▶ is the reader
 * choosing to load Spotify's player, which then starts playing (or waits for a second press, if the browser or
 * Spotify won't start it). "Carregar sempre" shows the real player straight away on later visits.
 */
export function PodcastBox(props: Props) {
  return props.own?.audioUrl ? <OwnPodcastBox {...props} own={props.own} audioUrl={props.own.audioUrl} /> : <SpotifyBox {...props} />;
}

function SpotifyBox({ podcast, episode, headingId = "podcast", className = "", wide = false }: Props) {
  const remembered = useSyncExternalStore(subscribeEmbeds, embedsAllowed, () => false);
  const [pressed, setPressed] = useState(false);
  const embedUrl = episode?.embedUrl ?? podcast.embedUrl;
  const minutes = episode?.durationSeconds ? Math.max(1, Math.round(episode.durationSeconds / 60)) : null;

  const player = pressed ? (
    <SpotifyPlayer embedUrl={embedUrl} autoplay />
  ) : remembered ? (
    <SpotifyPlayer embedUrl={embedUrl} autoplay={false} />
  ) : (
    <>
      <EpisodeBar episode={episode} onPlay={() => setPressed(true)} />
      <p className="mt-2 text-[11px] leading-snug text-muted">
        O ▶ carrega o leitor do Spotify, que pode guardar cookies.{" "}
        <button type="button" onClick={() => setEmbedsAllowed(true)} className="underline hover:text-ink">
          Carregar sempre
        </button>{" "}
        ·{" "}
        <Link href="/cookies" className="underline hover:text-ink">
          Saber mais
        </Link>
        {!wide && (
          <>
            {" "}
            ·{" "}
            <a href={episode?.url ?? podcast.url} target="_blank" rel="noopener noreferrer" className="font-bold text-ink underline">
              Abrir no Spotify ↗<span className="sr-only"> (abre a app ou um novo separador)</span>
            </a>
          </>
        )}
      </p>
    </>
  );

  const openLink = (
    <a
      href={episode?.url ?? podcast.url}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-ink/70 px-4 py-2 font-mono text-xs font-bold hover:bg-surface"
    >
      <SpotifyIcon /> Abrir no Spotify ↗<span className="sr-only"> (abre a app ou um novo separador)</span>
    </a>
  );

  return (
    <section
      aria-labelledby={headingId}
      className={`relative shrink-0 overflow-hidden rounded-2xl border border-line bg-[color-mix(in_srgb,#1db954_9%,var(--paper))] p-4 ${
        wide ? "sm:p-6" : ""
      } ${className}`}
    >
      <div className={wide ? "grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] md:items-center" : ""}>
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">
              {/* The narrow box says "De segunda a sexta" under its title. */}
              <MicIcon /> {wide ? "Podcast · segunda a sexta" : "Podcast"}
            </p>
            <Freshness publishedAt={episode?.publishedAt ?? null} />
          </div>
          <h2 id={headingId} className={`mt-2 font-bold leading-snug ${wide ? "text-2xl sm:text-3xl" : "text-xl"}`}>
            {wide ? (
              `O dia de ontem na política${minutes ? `, em ${minutes} minutos` : ""}`
            ) : (
              // The whole box opens every episode (the blog's Podcasts filter); the player and its links sit above this.
              <Link href={EPISODES_PATH} className="after:absolute after:inset-0 hover:underline">
                O dia de ontem na política{minutes ? `, em ${minutes} minutos` : ""}
              </Link>
            )}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {wide
              ? "De segunda a sexta, de manhã, um resumo do dia anterior: o que se votou no Parlamento, o que decidiu o Governo e o que disseram os partidos. Para ouvir a caminho do trabalho."
              : "De segunda a sexta, o essencial de ontem."}
          </p>
          {/* Script and voice are made with AI (the studio and a synthetic voice), and nobody reviews them before they go up. */}
          <p className="mt-1 font-mono text-[11px] text-muted">Voz e guião gerados por IA</p>
          {wide && <div className="hidden md:block md:max-w-xs">{openLink}</div>}
        </div>
        <div className={wide ? "" : "relative z-10 mt-3"}>
          {player}
          {/* Beside the cookie note when narrow; a button only once the real player is there, or on the blog. */}
          {(wide || pressed || remembered) && <div className={wide ? "md:hidden" : ""}>{openLink}</div>}
        </div>
      </div>
    </section>
  );
}

/**
 * The box with our own episode: its cover, title (opening its page) and our player, with the chapters on the bar and
 * where this browser left off; the apps it's on, for those who'd rather listen there. Nothing loads from Spotify.
 */
function OwnPodcastBox({
  own,
  audioUrl,
  headingId = "podcast",
  className = "",
  wide = false,
}: Props & { own: PodcastFeedEpisode; audioUrl: string }) {
  const minutes = own.durationSeconds ? Math.max(1, Math.round(own.durationSeconds / 60)) : null;
  const title = episodeTitle(own.title);
  const date = own.publishedAt ? shortDate(own.publishedAt) : null;
  const playable = { slug: own.slug, audioUrl, durationSeconds: own.durationSeconds };
  const cover = (sizes: string) =>
    isAllowedCover(own.imageUrl) && (
      <Image src={own.imageUrl} unoptimized={isCdnImage(own.imageUrl)} alt="" fill sizes={sizes} className="object-cover" />
    );
  return (
    <ListeningProvider>
      <section
        aria-labelledby={headingId}
        className={`relative shrink-0 overflow-hidden rounded-2xl border border-line bg-[color-mix(in_srgb,#1db954_9%,var(--paper))] p-4 ${
          wide ? "sm:p-6" : ""
        } ${className}`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">
            <MicIcon /> {wide ? "Podcast · segunda a sexta" : "Podcast"}
          </p>
          <Freshness publishedAt={own.publishedAt} />
        </div>
        <h2 id={headingId} className={`mt-2 font-bold leading-snug ${wide ? "text-2xl sm:text-3xl" : "text-xl"}`}>
          {/* The whole box opens every episode (the blog's Podcasts filter); the player and its links sit above this. */}
          <Link href={EPISODES_PATH} className="after:absolute after:inset-0 hover:underline">
            O dia de ontem na política{minutes ? `, em ${minutes} minutos` : ""}
          </Link>
        </h2>
        {wide ? (
          <>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              De segunda a sexta, de manhã, um resumo do dia anterior: o que se votou no Parlamento, o que decidiu o Governo e o que
              disseram os partidos. Para ouvir a caminho do trabalho.
            </p>
            <p className="mt-1 font-mono text-[11px] text-muted">Voz e guião gerados por IA</p>
            <div className="relative z-10 mt-3 flex items-center gap-3">
              <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-surface">{cover("56px")}</span>
              <span className="min-w-0 flex-1">
                <Link href={episodePath(own.slug)} className="line-clamp-2 text-sm font-bold leading-snug hover:underline">
                  {title}
                </Link>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-muted">
                  {[date, minutes ? `${minutes} min` : null].filter(Boolean).join(" · ")}
                  <ListeningLabel slug={own.slug} />
                </span>
              </span>
            </div>
            <div className="relative z-10 mt-3">
              <EpisodePlayer episode={playable} title={title} chapters={own.chapters} />
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">Segunda a sexta · Voz e guião por IA</p>
            {/* The owner's design: the episode in a card with a big ▶, which opens into the player while it plays. */}
            <div className="relative z-10 mt-4">
              <CardPlayer
                episode={playable}
                title={title}
                href={episodePath(own.slug)}
                date={date}
                cover={cover("88px")}
                chapters={own.chapters}
              />
            </div>
          </>
        )}
        <div className={`relative z-10 mt-4 flex items-center gap-2 text-sm text-muted ${wide ? "justify-end" : "justify-between"}`}>
          <span aria-hidden="true">Ouvir em</span>
          <AppIcons apps={podcastApps(own)} label={`Ouvir em: ${title}`} />
        </div>
      </section>
    </ListeningProvider>
  );
}

/**
 * The episodes before the newest one (blog, Podcasts filter), as rows like the box's play bar. As in the box, nothing
 * comes from Spotify until the reader presses ▶, which loads Spotify's player on that episode only.
 */
export function EpisodeList({ podcast, episodes, className = "" }: { podcast: Podcast; episodes: PodcastEpisode[]; className?: string }) {
  const remembered = useSyncExternalStore(subscribeEmbeds, embedsAllowed, () => false);
  const [playing, setPlaying] = useState<number | null>(null);
  if (episodes.length === 0) return null;
  return (
    <section aria-labelledby="episodios-anteriores" className={className}>
      <h2 id="episodios-anteriores" className="font-mono text-xs font-bold uppercase tracking-widest text-muted">
        Episódios anteriores
      </h2>
      <ul className="mt-3 grid gap-2">
        {episodes.map((episode, index) => (
          <li key={episode.url ?? index}>
            {playing === index && episode.embedUrl ? (
              <SpotifyPlayer embedUrl={episode.embedUrl} autoplay />
            ) : (
              <EpisodeBar episode={episode} onPlay={() => setPlaying(index)} />
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] leading-snug text-muted">
        {!remembered && (
          <>
            O ▶ carrega o leitor do Spotify, que pode guardar cookies.{" "}
            <Link href="/cookies" className="underline hover:text-ink">
              Saber mais
            </Link>{" "}
            ·{" "}
          </>
        )}
        <a href={podcast.url} target="_blank" rel="noopener noreferrer" className="font-bold text-ink underline">
          Ver todos no Spotify ↗<span className="sr-only"> (abre a app ou um novo separador)</span>
        </a>
      </p>
    </section>
  );
}

/** "Novo · hoje" on the morning it comes out; "De ontem" the day after; otherwise just the date. */
function Freshness({ publishedAt }: { publishedAt: string | null }) {
  // Says the day in the browser only: a cached page from yesterday mustn't say "hoje".
  const now = useSyncExternalStore(
    noSubscribe,
    () => Math.floor(Date.now() / 60_000),
    () => null,
  );
  const published = publishedAt ? new Date(publishedAt) : null;
  if (!published || Number.isNaN(published.getTime()) || now === null)
    return <span className="font-mono text-[11px] text-muted">Episódio mais recente</span>;
  const today = lisbonDayFrom(now * 60_000, 0);
  const yesterday = lisbonDayFrom(now * 60_000, -1);
  const day = lisbonDay(published.toISOString());
  if (day === today)
    return (
      <span className="shrink-0 whitespace-nowrap rounded-full bg-[#1db954] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-black">
        Novo · hoje
      </span>
    );
  return <span className="font-mono text-[11px] text-muted">{day === yesterday ? "De ontem" : `De ${shortDate(publishedAt!)}`}</span>;
}
const noSubscribe = () => () => {};

/** Looks like Spotify's compact player; loads nothing from Spotify. */
function EpisodeBar({ episode, onPlay }: { episode: PodcastEpisode | null; onPlay: () => void }) {
  // Spotify's titles start with the date ("18 nov. · …"): it goes on the details line, so the title has the room.
  const title = episode?.title ? episodeTitle(episode.title) : "Episódio mais recente";
  const date = episode?.publishedAt ? shortDate(episode.publishedAt) : null;
  const titleLink = latestTitleLink(episode);
  const details = [date, episode?.durationSeconds ? `${Math.max(1, Math.round(episode.durationSeconds / 60))} min` : null].filter(Boolean);
  return (
    <div className="flex items-center gap-3 rounded-xl bg-[#121212] p-2.5 text-white">
      <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-[#2a2a2a]">
        {isAllowedCover(episode?.imageUrl ?? null) ? (
          <Image
            src={episode!.imageUrl!}
            unoptimized={isCdnImage(episode!.imageUrl!)}
            alt={`Capa: ${episode!.title}`}
            aria-hidden="true"
            fill
            sizes="64px"
            className="object-cover"
          />
        ) : (
          <span aria-hidden="true" className="flex size-full items-center justify-center font-mono text-2xl font-bold text-[#f2c94c]">
            P
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-3 text-sm font-bold leading-snug">
          {titleLink?.external ? (
            <a href={titleLink.href} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {title}
              <span className="sr-only"> (abre o Spotify num novo separador)</span>
            </a>
          ) : titleLink ? (
            <Link href={titleLink.href} className="hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </span>
        <span className="mt-1 block truncate font-mono text-[11px] text-white/70">
          {details.length > 0 ? details.join(" · ") : "Politicando · o podcast"}
        </span>
      </span>
      <button
        type="button"
        onClick={onPlay}
        // Which episode, by its day: the newest or an earlier one.
        {...umamiEvent("podcast-play", { episode: episode?.publishedAt?.slice(0, 10) })}
        aria-label={`Ouvir aqui: ${title}`}
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <PlayIcon />
      </button>
    </div>
  );
}

/** "18 nov" (pt-PT on its own writes "18/11"). */
const shortDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("pt-PT", { ...options, timeZone: "Europe/Lisbon" }).format(date);
  return `${part({ day: "numeric" })} ${part({ month: "short" }).replace(".", "")}`;
};

// --- Spotify's player. With autoplay, through Spotify's iFrame API so the press that loaded it also starts it. ---

type Controller = { addListener: (event: string, callback: () => void) => void; play: () => void; destroy?: () => void };
type IFrameApi = {
  createController: (element: HTMLElement, options: Record<string, unknown>, callback: (controller: Controller) => void) => void;
};
declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: IFrameApi) => void;
  }
}

let iframeApi: Promise<IFrameApi> | null = null;
/** Spotify's iFrame API, loaded once and only after the reader pressed play. */
function loadIframeApi(): Promise<IFrameApi> {
  iframeApi ??= new Promise<IFrameApi>((resolve, reject) => {
    window.onSpotifyIframeApiReady = resolve;
    const script = document.createElement("script");
    script.src = "https://open.spotify.com/embed/iframe-api/v1";
    script.async = true;
    script.onerror = () => {
      iframeApi = null;
      reject(new Error("Spotify iFrame API"));
    };
    document.body.appendChild(script);
  });
  return iframeApi;
}

/** spotify:episode:ID from https://open.spotify.com/embed/episode/ID?… */
const uriOf = (embedUrl: string) => {
  const match = new URL(embedUrl).pathname.match(/\/embed\/(show|episode)\/([A-Za-z0-9]+)/);
  return match ? `spotify:${match[1]}:${match[2]}` : null;
};

function SpotifyPlayer({ embedUrl, autoplay }: { embedUrl: string; autoplay: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  // The plain player when autoplay isn't wanted, or the iFrame API doesn't answer in time.
  const [plain, setPlain] = useState(!autoplay);

  useEffect(() => {
    if (plain) return;
    const uri = uriOf(embedUrl);
    if (!uri || !host.current) return setPlain(true);
    let controller: Controller | null = null;
    let done = false;
    // Gone before Spotify answered (another episode, the plain player, or the page left): make no player.
    let cancelled = false;
    // Spotify replaces the element it's given with its iframe, so it gets one React doesn't manage.
    const target = document.createElement("div");
    host.current.replaceChildren(target);
    const fallback = window.setTimeout(() => !done && setPlain(true), 4000);
    loadIframeApi()
      .then((api) => {
        if (cancelled) return;
        api.createController(target, { uri, width: "100%", height: PLAYER_HEIGHT }, (created) => {
          if (cancelled) return created.destroy?.();
          done = true;
          window.clearTimeout(fallback);
          controller = created;
          created.addListener("ready", () => created.play());
        });
      })
      .catch(() => !cancelled && setPlain(true));
    const element = host.current;
    return () => {
      cancelled = true;
      window.clearTimeout(fallback);
      controller?.destroy?.();
      element.replaceChildren();
    };
  }, [embedUrl, plain]);

  if (plain) {
    return (
      <iframe
        src={embedUrl}
        title="Podcast do Politicando no Spotify"
        className="block w-full rounded-xl"
        style={{ height: PLAYER_HEIGHT }}
        loading="lazy"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  }
  return <div ref={host} className="overflow-hidden rounded-xl bg-[#121212]" style={{ height: PLAYER_HEIGHT }} />;
}

function MicIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="ml-0.5 size-5" fill="currentColor">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}

/** Spotify's mark, in its green, to say where the link goes. */
function SpotifyIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
      <circle cx="12" cy="12" r="11" fill="#1db954" />
      <path
        d="M6.5 9.3c3.8-1.1 8-.8 11.2 1M7.2 12.4c3.1-.9 6.5-.6 9.2.9M7.8 15.3c2.5-.7 5.1-.5 7.2.7"
        fill="none"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
