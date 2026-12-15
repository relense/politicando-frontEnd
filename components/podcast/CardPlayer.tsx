"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { chapterAt } from "./EpisodePlayer";
import { clock, PlayButton, useListening, useProgress, type Playable } from "./Listening";
import { ListeningLabel } from "./RowProgress";

type Chapter = { start: number; title: string };

/**
 * The home page box's episode card (the owner's design): stopped, the cover, title, date · length and a big ▶; once it
 * plays here, it opens into a player: the bar in chapters, the time gone and left with the chapter between, then
 * speed, ±15 s, ❚❚ and the episode's page.
 */
export function CardPlayer({
  episode,
  title,
  href,
  date,
  cover,
  chapters,
}: {
  episode: Playable;
  title: string;
  href: string;
  date: string | null;
  cover: ReactNode;
  chapters: Chapter[];
}) {
  const listening = useListening();
  const kept = useProgress(episode.slug);
  const open = listening.current === episode.slug;
  const duration = (open && listening.duration) || kept?.duration || episode.durationSeconds || 0;
  const position = open ? listening.position : 0;
  const chapter = chapterAt(chapters, position);
  const length = episode.durationSeconds ? clock(episode.durationSeconds) : null;

  return (
    <div className="rounded-xl bg-[color-mix(in_srgb,var(--paper)_60%,transparent)] p-3">
      <div className="flex items-center gap-3">
        <span className="relative size-[88px] shrink-0 overflow-hidden rounded-lg bg-surface">{cover}</span>
        <span className="min-w-0 flex-1">
          <Link href={href} className="line-clamp-3 font-bold leading-snug hover:underline">
            {title}
          </Link>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
            <span>{[date, length].filter(Boolean).join(" · ")}</span>
            {!open && <ListeningLabel slug={episode.slug} />}
          </span>
        </span>
        {!open && <PlayButton episode={episode} title={title} size="xl" />}
      </div>

      {open && (
        <div className="mt-4">
          <ChapterBar
            chapters={chapters}
            position={position}
            duration={duration}
            onSeek={(seconds) => listening.seek(episode, seconds, false)}
            label={chapter ? `${clock(position)} de ${clock(duration)}, ${chapter.title}` : `${clock(position)} de ${clock(duration)}`}
          />
          <div className="mt-2 flex items-center justify-between gap-2 font-mono text-xs tabular-nums text-muted">
            <span className="text-ink">{clock(position)}</span>
            <span className="min-w-0 truncate text-center font-sans" aria-live="polite">
              {chapter && (
                <>
                  <span className="sr-only">A ouvir: </span>
                  {chapter.title}
                </>
              )}
            </span>
            <span>−{clock(Math.max(0, duration - position))}</span>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <button
              type="button"
              onClick={listening.cycleRate}
              aria-label={`Velocidade: ${listening.rate}×. Mudar`}
              className="flex h-11 min-w-11 items-center justify-center rounded-full font-mono text-xs font-bold hover:bg-surface"
            >
              {listening.rate}×
            </button>
            <Skip seconds={-15} onClick={() => listening.skip(-15)} />
            <PlayButton episode={episode} title={title} size="xl" />
            <Skip seconds={15} onClick={() => listening.skip(15)} />
            <Link
              href={href}
              aria-label="Abrir a página do episódio"
              className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink"
            >
              <OpenIcon />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

/** The bar cut into the chapters (a gap between each), green as far as it's played; a slider over it to move. */
function ChapterBar({
  chapters,
  position,
  duration,
  onSeek,
  label,
}: {
  chapters: Chapter[];
  position: number;
  duration: number;
  onSeek: (seconds: number) => void;
  label: string;
}) {
  const starts = chapters.filter((chapter) => chapter.start > 0 && chapter.start < duration).map((chapter) => chapter.start);
  const bounds = [0, ...starts, duration];
  const parts = bounds.slice(0, -1).map((start, index) => ({ start, end: bounds[index + 1]! }));
  const filled = duration ? (position / duration) * 100 : 0;
  return (
    <div className="relative h-5">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 flex h-1 -translate-y-1/2 gap-0.5">
        {parts.map((part) => {
          const done = Math.min(1, Math.max(0, (position - part.start) / (part.end - part.start || 1)));
          return (
            <span
              key={part.start}
              className="h-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink)_25%,transparent)]"
              style={{ flexGrow: part.end - part.start, flexBasis: 0 }}
            >
              <span className="block h-full bg-[#1db954]" style={{ width: `${done * 100}%` }} />
            </span>
          );
        })}
      </div>
      <input
        type="range"
        min={0}
        max={Math.max(1, Math.round(duration))}
        step={1}
        value={Math.min(Math.round(position), Math.round(duration))}
        disabled={!duration}
        onChange={(event) => onSeek(Number(event.target.value))}
        aria-label="Posição no episódio"
        aria-valuetext={label}
        className="podcast-range podcast-range-bare absolute inset-0 w-full"
        style={{ ["--filled" as string]: `${filled}%` }}
      />
    </div>
  );
}

function Skip({ seconds, onClick }: { seconds: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={seconds < 0 ? `Recuar ${-seconds} segundos` : `Avançar ${seconds} segundos`}
      className="flex size-12 items-center justify-center rounded-full border border-line font-mono text-xs font-bold hover:bg-surface"
    >
      {seconds < 0 ? `−${-seconds}` : `+${seconds}`}
    </button>
  );
}

const OpenIcon = () => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className="size-5"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M14 4h6v6" />
    <path d="M20 4 10 14" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);
