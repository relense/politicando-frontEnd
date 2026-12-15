/**
 * How far the reader got in each episode, kept in this browser only (localStorage): no account, nothing sent anywhere.
 * Only our own player counts; listening in Spotify or another app doesn't show here.
 */
export type Progress = { position: number; duration: number };

const PREFIX = "politicando:ouvir:";
/** Less than this into an episode isn't progress worth keeping. */
const MIN_SECONDS = 10;
/** This close to the end counts as heard. */
const END_SECONDS = 20;
const CHANGED = "politicando:ouvir";

/** What's stored for an episode, as text (a stable value for useSyncExternalStore); null when none or storage is blocked. */
export function storedProgress(slug: string): string | null {
  try {
    return localStorage.getItem(PREFIX + slug);
  } catch {
    return null;
  }
}

export function readProgress(slug: string): Progress | null {
  try {
    const raw = JSON.parse(storedProgress(slug) ?? "null") as unknown;
    if (!raw || typeof raw !== "object") return null;
    const { position, duration } = raw as Record<string, unknown>;
    if (typeof position !== "number" || typeof duration !== "number" || !(duration > 0) || !(position >= 0)) return null;
    return { position: Math.min(position, duration), duration };
  } catch {
    return null;
  }
}

export function saveProgress(slug: string, position: number, duration: number) {
  if (!(duration > 0) || !Number.isFinite(position)) return;
  try {
    if (position < MIN_SECONDS) localStorage.removeItem(PREFIX + slug);
    else localStorage.setItem(PREFIX + slug, JSON.stringify({ position: Math.round(position), duration: Math.round(duration) }));
    window.dispatchEvent(new Event(CHANGED));
  } catch {
    // Storage full or blocked: progress just isn't kept.
  }
}

export const isListened = (progress: Progress | null) => Boolean(progress && progress.duration - progress.position <= END_SECONDS);

/** «Faltam 2 min» while partway, «Ouvido» at the end; null before starting. */
export function listeningLabel(progress: Progress | null): string | null {
  if (!progress) return null;
  if (isListened(progress)) return "Ouvido";
  return `Faltam ${Math.max(1, Math.round((progress.duration - progress.position) / 60))} min`;
}

/** For useSyncExternalStore: changes in this tab and in others. */
export function subscribeProgress(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}
