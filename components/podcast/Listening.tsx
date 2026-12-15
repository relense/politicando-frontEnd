"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { readProgress, saveProgress, storedProgress, subscribeProgress, type Progress } from "@/lib/listening";
import { umamiEvent } from "@/lib/analytics";

/** What can be played: our own mp3 on the CDN (it answers byte ranges, so skipping ahead works). */
export type Playable = { slug: string; audioUrl: string; durationSeconds: number | null };

type State = {
  /** The episode loaded in the page's one player, if any. */
  current: string | null;
  playing: boolean;
  position: number;
  duration: number;
  rate: number;
  muted: boolean;
};

type Controls = State & {
  toggle: (episode: Playable) => void;
  /** Moves to that second; plays from there unless `play` is false (the slider only moves). */
  seek: (episode: Playable, seconds: number, play?: boolean) => void;
  skip: (seconds: number) => void;
  cycleRate: () => void;
  toggleMute: () => void;
};

const RATES = [1, 1.25, 1.5, 2, 0.75];
const Context = createContext<Controls | null>(null);

/**
 * The page's one audio player, shared by the big player, the chapters and the list's ▶ buttons: one episode plays at a
 * time. Nothing loads before the reader presses play. Where they stopped is kept in this browser (lib/listening.ts), and
 * the episode starts there next time.
 */
export function ListeningProvider({ children }: { children: ReactNode }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<State>({ current: null, playing: false, position: 0, duration: 0, rate: 1, muted: false });
  const lastSaved = useRef(0);
  // The loaded episode's slug (named apart from refs' `.current` for the hooks' checks).
  const loaded = state.current;
  const rate = state.rate;

  const element = useCallback(() => {
    if (!audio.current) {
      audio.current = new Audio();
      audio.current.preload = "none";
    }
    return audio.current;
  }, []);

  const save = useCallback(
    (force = false) => {
      const player = audio.current;
      if (!player || !loaded || !(player.duration > 0)) return;
      const now = Date.now();
      if (!force && now - lastSaved.current < 5000) return;
      lastSaved.current = now;
      saveProgress(loaded, player.currentTime, player.duration);
    },
    [loaded],
  );

  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    const sync = () =>
      setState((previous) => ({
        ...previous,
        playing: !player.paused,
        position: player.currentTime,
        duration: Number.isFinite(player.duration) ? player.duration : previous.duration,
      }));
    const onTime = () => {
      sync();
      save();
    };
    const onStop = () => {
      sync();
      save(true);
    };
    player.addEventListener("timeupdate", onTime);
    player.addEventListener("play", sync);
    player.addEventListener("pause", onStop);
    player.addEventListener("ended", onStop);
    player.addEventListener("loadedmetadata", sync);
    return () => {
      player.removeEventListener("timeupdate", onTime);
      player.removeEventListener("play", sync);
      player.removeEventListener("pause", onStop);
      player.removeEventListener("ended", onStop);
      player.removeEventListener("loadedmetadata", sync);
    };
  }, [loaded, save]);

  // Leaving the page keeps where they were, then lets the audio go.
  const saveLatest = useRef(save);
  useEffect(() => {
    saveLatest.current = save;
  }, [save]);
  // Closing the tab or loading another page runs no cleanup: save as the page goes away.
  useEffect(() => {
    const onHide = () => saveLatest.current(true);
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);
  useEffect(
    () => () => {
      saveLatest.current(true);
      const player = audio.current;
      if (player) {
        player.pause();
        player.removeAttribute("src");
        player.load();
      }
    },
    [],
  );

  const load = useCallback(
    (episode: Playable, at?: number) => {
      const player = element();
      if (loaded !== episode.slug) {
        if (loaded) save(true);
        player.pause();
        player.src = episode.audioUrl;
        const kept = readProgress(episode.slug);
        // A finished episode starts again from the top.
        const start = at ?? (kept && kept.duration - kept.position > 20 ? kept.position : 0);
        player.currentTime = start;
        setState((previous) => ({
          ...previous,
          current: episode.slug,
          position: start,
          duration: episode.durationSeconds ?? 0,
        }));
      } else if (at !== undefined) {
        player.currentTime = at;
      }
      player.playbackRate = rate;
      return player;
    },
    [element, save, loaded, rate],
  );

  const controls: Controls = {
    ...state,
    toggle: (episode) => {
      const player = loaded === episode.slug ? element() : load(episode);
      if (player.paused) void player.play().catch(() => setState((previous) => ({ ...previous, playing: false })));
      else player.pause();
    },
    seek: (episode, seconds, play = true) => {
      const player = load(episode, Math.max(0, seconds));
      setState((previous) => ({ ...previous, position: Math.max(0, seconds) }));
      if (play && player.paused) void player.play().catch(() => undefined);
      // Moved but not playing: keep the new place, as a pause would.
      // (Its length from the feed when the audio hasn't loaded yet, as on a row's bar.)
      const length = player.duration > 0 ? player.duration : (episode.durationSeconds ?? 0);
      if (!play && player.paused && length > 0) saveProgress(episode.slug, Math.max(0, seconds), length);
    },
    skip: (seconds) => {
      const player = audio.current;
      if (!player || !loaded) return;
      const end = Number.isFinite(player.duration) ? player.duration : Infinity;
      player.currentTime = Math.min(end, Math.max(0, player.currentTime + seconds));
      setState((previous) => ({ ...previous, position: player.currentTime }));
    },
    cycleRate: () => {
      const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!;
      if (audio.current) audio.current.playbackRate = next;
      setState((previous) => ({ ...previous, rate: next }));
    },
    toggleMute: () => {
      const player = element();
      player.muted = !player.muted;
      setState((previous) => ({ ...previous, muted: player.muted }));
    },
  };

  return <Context.Provider value={controls}>{children}</Context.Provider>;
}

export function useListening(): Controls {
  const value = useContext(Context);
  if (!value) throw new Error("useListening outside ListeningProvider");
  return value;
}

const noProgress = () => null;
/** What this browser remembers of an episode; null on the server and before any listening. */
export function useProgress(slug: string): Progress | null {
  const raw = useSyncExternalStore(subscribeProgress, () => storedProgress(slug), noProgress);
  return raw === null ? null : readProgress(slug);
}

/** "1:52" / "1:02:05". */
export function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** The ▶/❚❚ button for an episode, big on the player and the featured card, small on the list's covers. */
export function PlayButton({
  episode,
  title,
  size = "md",
  className = "",
}: {
  episode: Playable;
  title: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const listening = useListening();
  const playing = listening.current === episode.slug && listening.playing;
  const sizes = { xs: "size-7", sm: "size-9", md: "size-12", lg: "size-14", xl: "size-16" };
  return (
    <button
      type="button"
      onClick={() => listening.toggle(episode)}
      {...umamiEvent("podcast-play-own", { episode: episode.slug.slice(0, 10) })}
      aria-label={`${playing ? "Pausa" : "Ouvir"}: ${title}`}
      aria-pressed={playing}
      className={`flex ${sizes[size]} shrink-0 items-center justify-center rounded-full bg-[#f4f1ea] text-black shadow transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${className}`}
    >
      {playing ? <PauseIcon /> : <PlayIcon />}
    </button>
  );
}

export const PlayIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="ml-0.5 size-[40%]" fill="currentColor">
    <path d="M7 4.5v15l12.5-7.5z" />
  </svg>
);
export const PauseIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[40%]" fill="currentColor">
    <path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" />
  </svg>
);
