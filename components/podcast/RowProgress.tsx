"use client";

import { isListened, listeningLabel } from "@/lib/listening";
import { useState, type PointerEvent } from "react";
import { clock, useListening, useProgress, type Playable } from "./Listening";

/** How far this browser got: live while it plays here (shown from the first second), else what was kept (from 10 s on). */
function useRowProgress(slug: string) {
  const listening = useListening();
  const kept = useProgress(slug);
  if (listening.current === slug && listening.duration > 0) return { position: listening.position, duration: listening.duration };
  return kept && kept.position >= 10 ? kept : null;
}

/** «Faltam 2 min» in amber while partway, «✓ Ouvido» in green at the end; nothing before listening. */
export function ListeningLabel({ slug }: { slug: string }) {
  const progress = useRowProgress(slug);
  const label = listeningLabel(progress);
  if (!label) return null;
  return isListened(progress) ? (
    <span className="font-bold text-[color:var(--stage-approved)]">✓ {label}</span>
  ) : (
    <span className="font-bold text-[color:var(--vote-up)]">{label}</span>
  );
}

/**
 * The bar under a row while partway through: a slider to drag (or move with the arrow keys) to another place,
 * which shows the time under the pointer while hovered. Moving it doesn't start playing.
 */
export function ListeningBar({ slug, episode, title }: { slug: string; episode: Playable | null; title: string }) {
  const listening = useListening();
  const progress = useRowProgress(slug);
  const [hover, setHover] = useState<{ x: number; seconds: number } | null>(null);
  if (!progress || isListened(progress)) return null;
  const { position, duration } = progress;
  const filled = `${(position / duration) * 100}%`;
  if (!episode) {
    return (
      <span aria-hidden="true" className="mt-2 block h-1 w-full max-w-44 overflow-hidden rounded-full bg-line">
        <span className="block h-full rounded-full bg-[color:var(--vote-up)]" style={{ width: filled }} />
      </span>
    );
  }
  const onPointerMove = (event: PointerEvent<HTMLInputElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.min(box.width, Math.max(0, event.clientX - box.left));
    setHover({ x, seconds: (x / box.width) * duration });
  };
  return (
    <span className="relative z-10 mt-1 block h-4 w-full max-w-44">
      <input
        type="range"
        min={0}
        max={Math.max(1, Math.round(duration))}
        step={1}
        value={Math.min(Math.round(position), Math.round(duration))}
        onChange={(event) => listening.seek(episode, Number(event.target.value), false)}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(null)}
        aria-label={`Posição em: ${title}`}
        aria-valuetext={`${clock(position)} de ${clock(duration)}`}
        className="podcast-range podcast-range-row absolute inset-0 w-full"
        style={{ ["--filled" as string]: filled }}
      />
      {hover && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-full mb-1 -translate-x-1/2 rounded bg-ink px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-paper"
          // Kept over the bar at its ends (the label is about 40px wide).
          style={{ left: `clamp(20px, ${hover.x}px, calc(100% - 20px))` }}
        >
          {clock(hover.seconds)}
        </span>
      )}
    </span>
  );
}
