"use client";

import { clock, PlayButton, useListening, useProgress, type Playable } from "./Listening";

type Chapter = { start: number; title: string };

/** Which chapter is playing at this second (the last that started), or null without chapters. */
export const chapterAt = (chapters: Chapter[], seconds: number) => chapters.findLast((chapter) => chapter.start <= seconds + 0.5) ?? null;

/**
 * The episode page's player: ▶, 15 s back and forward, the bar with each chapter's mark (press or drag it to move),
 * the time, speed and sound. Before anything plays it shows where this browser left off.
 */
export function EpisodePlayer({
  episode,
  title,
  chapters,
  compact = false,
}: {
  episode: Playable;
  title: string;
  chapters: Chapter[];
  /** For a narrow box (the home page's): the controls on one line, the bar and the time under them, whatever the screen. */
  compact?: boolean;
}) {
  const listening = useListening();
  const kept = useProgress(episode.slug);
  const active = listening.current === episode.slug;
  const duration = (active && listening.duration) || kept?.duration || episode.durationSeconds || 0;
  const position = active ? listening.position : (kept?.position ?? 0);
  const chapter = chapterAt(chapters, position);
  const disabled = !duration;

  return (
    <div
      className={`flex flex-wrap items-center gap-3 rounded-xl border border-line bg-[color-mix(in_srgb,var(--paper)_75%,transparent)] p-3 ${
        compact ? "" : "sm:flex-nowrap sm:gap-4 sm:p-4"
      }`}
    >
      <div className="flex items-center gap-2">
        <SkipButton seconds={-15} disabled={!active} onClick={() => listening.skip(-15)} />
        <PlayButton episode={episode} title={title} size="lg" />
        <SkipButton seconds={15} disabled={!active} onClick={() => listening.skip(15)} />
      </div>

      <div className={`order-last w-full min-w-0 ${compact ? "" : "sm:order-none sm:flex-1"}`}>
        <p className="truncate text-xs text-muted" aria-live="polite">
          {chapter ? (
            <>
              A ouvir: <b className="text-ink">{chapter.title}</b>
            </>
          ) : (
            " "
          )}
        </p>
        <div className="relative mt-1.5 h-5">
          {/* The chapter marks sit on the track, under the slider. */}
          {duration > 0 &&
            chapters
              .filter((item) => item.start > 0 && item.start < duration)
              .map((item) => (
                <span
                  key={item.start}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 z-10 h-2.5 w-0.5 -translate-y-1/2 rounded bg-paper/70"
                  style={{ left: `${(item.start / duration) * 100}%` }}
                />
              ))}
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.round(duration))}
            step={1}
            value={Math.min(Math.round(position), Math.round(duration))}
            disabled={disabled}
            onChange={(event) => listening.seek(episode, Number(event.target.value), false)}
            aria-label="Posição no episódio"
            aria-valuetext={`${clock(position)} de ${clock(duration)}${chapter ? `, ${chapter.title}` : ""}`}
            className="podcast-range absolute inset-0 w-full"
            style={{ ["--filled" as string]: `${duration ? (position / duration) * 100 : 0}%` }}
          />
        </div>
      </div>

      <p className={`whitespace-nowrap font-mono text-xs tabular-nums text-muted ${compact ? "order-last ml-auto" : "ml-auto sm:ml-0"}`}>
        <span className="text-ink">{clock(position)}</span> / {duration ? clock(duration) : "–:––"}
      </p>
      <button
        type="button"
        onClick={listening.cycleRate}
        style={compact ? { marginLeft: "auto" } : undefined}
        aria-label={`Velocidade: ${listening.rate}×. Mudar`}
        className="min-w-11 rounded-lg border border-line px-2 py-1.5 font-mono text-xs font-bold hover:bg-surface"
      >
        {String(listening.rate).replace(".", ",")}×
      </button>
      <button
        type="button"
        onClick={listening.toggleMute}
        aria-label={listening.muted ? "Ligar o som" : "Tirar o som"}
        aria-pressed={listening.muted}
        className="flex size-9 items-center justify-center rounded-lg hover:bg-surface"
      >
        <SoundIcon muted={listening.muted} />
      </button>
    </div>
  );
}

function SkipButton({ seconds, disabled, onClick }: { seconds: number; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={seconds < 0 ? `Recuar ${-seconds} segundos` : `Avançar ${seconds} segundos`}
      className="flex size-9 items-center justify-center rounded-full border border-line font-mono text-[10px] font-bold hover:bg-surface disabled:opacity-60"
    >
      {seconds < 0 ? `−${-seconds}` : `+${seconds}`}
    </button>
  );
}

const SoundIcon = ({ muted }: { muted: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className="size-4"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />}
  </svg>
);

/**
 * «Neste episódio»: each chapter with its time; pressing one plays from there. The one playing is marked «A tocar».
 */
export function ChapterList({ episode, chapters }: { episode: Playable; chapters: Chapter[] }) {
  const listening = useListening();
  const active = listening.current === episode.slug;
  const now = active ? chapterAt(chapters, listening.position) : null;
  return (
    <ol className="flex flex-col divide-y divide-line">
      {chapters.map((chapter) => {
        const playing = now?.start === chapter.start && listening.playing;
        return (
          <li key={chapter.start}>
            <button
              type="button"
              onClick={() => listening.seek(episode, chapter.start)}
              aria-current={playing ? "true" : undefined}
              className={`flex w-full items-center gap-4 rounded-lg px-2 py-2.5 text-left hover:bg-surface ${
                playing ? "bg-[color-mix(in_srgb,#1db954_12%,var(--paper))]" : ""
              }`}
            >
              <span
                className={`w-10 shrink-0 font-mono text-xs tabular-nums ${playing ? "font-bold text-[color:var(--stage-approved)]" : "text-muted"}`}
              >
                {clock(chapter.start)}
              </span>
              <span className="min-w-0 flex-1 text-sm font-bold leading-snug">{chapter.title}</span>
              {playing ? (
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[color:var(--stage-approved)]">
                  A tocar
                </span>
              ) : (
                <span aria-hidden="true" className="text-xs text-muted">
                  ▸
                </span>
              )}
              <span className="sr-only">{playing ? "" : `: ouvir a partir de ${clock(chapter.start)}`}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
