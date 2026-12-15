"use client";

import { isListened, listeningLabel } from "@/lib/listening";
import { useListening, useProgress } from "./Listening";

/** How far this browser got: live while it plays here, else what was kept. */
function useRowProgress(slug: string) {
  const listening = useListening();
  const kept = useProgress(slug);
  if (listening.current === slug && listening.duration > 0) return { position: listening.position, duration: listening.duration };
  return kept;
}

/** «Faltam 2 min» in amber while partway, «✓ Ouvido» in green at the end; nothing before listening. */
export function ListeningLabel({ slug }: { slug: string }) {
  const progress = useRowProgress(slug);
  const label = listeningLabel(progress && progress.position >= 10 ? progress : null);
  if (!label) return null;
  return isListened(progress) ? (
    <span className="font-bold text-[color:var(--stage-approved)]">✓ {label}</span>
  ) : (
    <span className="font-bold text-[color:var(--vote-up)]">{label}</span>
  );
}

/** The bar under a row while partway through. */
export function ListeningBar({ slug }: { slug: string }) {
  const progress = useRowProgress(slug);
  if (!progress || progress.position < 10 || isListened(progress)) return null;
  return (
    <span aria-hidden="true" className="mt-2 block h-1 w-full max-w-44 overflow-hidden rounded-full bg-line">
      <span
        className="block h-full rounded-full bg-[color:var(--vote-up)]"
        style={{ width: `${(progress.position / progress.duration) * 100}%` }}
      />
    </span>
  );
}
