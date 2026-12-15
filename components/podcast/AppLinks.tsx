"use client";

import { useState } from "react";

export type App = { key: string; name: string; url: string };

/** Each app's mark in its own colour; one not drawn yet shows its initial. */
const COLOURS: Record<string, string> = {
  spotify: "#1db954",
  apple: "#a855f7",
  "youtube-music": "#ff0033",
  "pocket-casts": "#f43e37",
  "amazon-music": "#25d1da",
  rss: "#f26522",
};

export function AppMark({ app, className = "size-5" }: { app: Pick<App, "key" | "name">; className?: string }) {
  const colour = COLOURS[app.key] ?? "var(--muted)";
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-black ${className}`}
      style={{ background: colour }}
    >
      {app.key === "spotify" ? (
        <svg viewBox="0 0 24 24" className="size-[70%]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M6.5 9.4c3.6-1.1 7.5-.8 10.6 1M7.2 12.7c2.9-.9 6.1-.6 8.6.9M8 15.8c2.2-.6 4.5-.4 6.4.7" />
        </svg>
      ) : app.key === "rss" ? (
        <svg viewBox="0 0 24 24" className="size-[62%]" fill="currentColor">
          <circle cx="6" cy="18" r="2.2" />
          <path d="M4 10.5a9.5 9.5 0 0 1 9.5 9.5h-2.8A6.7 6.7 0 0 0 4 13.3zM4 4.5A15.5 15.5 0 0 1 19.5 20h-2.8A12.7 12.7 0 0 0 4 7.3z" />
        </svg>
      ) : (
        app.name.charAt(0)
      )}
    </span>
  );
}

const newTab = (app: App) => (app.key === "spotify" ? " (abre a app ou um novo separador)" : " (abre num novo separador)");

/** «Ouvir na tua app»: a pill per app, with its name. */
export function AppPills({ apps, link }: { apps: App[]; link?: { url: string; title: string } }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {apps.map((app) => (
        <li key={app.key}>
          <a
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-full border border-line bg-[color-mix(in_srgb,var(--paper)_60%,transparent)] py-1.5 pl-2 pr-3.5 text-xs font-bold hover:bg-surface"
          >
            <AppMark app={app} />
            {app.name}
            <span className="sr-only">{newTab(app)}</span>
          </a>
        </li>
      ))}
      {link && (
        <li>
          <ShareButton url={link.url} title={link.title} variant="copy" />
        </li>
      )}
    </ul>
  );
}

/** Small round marks only, named for screen readers: the list's rows and its header. */
export function AppIcons({ apps, label }: { apps: App[]; label: string }) {
  return (
    <ul aria-label={label} className="flex items-center gap-1.5">
      {apps.map((app) => (
        <li key={app.key}>
          <a
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            title={app.name}
            className="flex size-7 items-center justify-center rounded-lg border border-line hover:bg-surface"
          >
            <AppMark app={app} className="size-4" />
            <span className="sr-only">
              {app.name}
              {newTab(app)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * Shares the episode (the phone's own share sheet) or copies its address where there is none. `copy` always copies.
 */
export function ShareButton({ url, title, variant = "share" }: { url: string; title: string; variant?: "share" | "copy" }) {
  const [done, setDone] = useState(false);
  const absolute = () => new URL(url, window.location.href).toString();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(absolute());
      setDone(true);
      window.setTimeout(() => setDone(false), 2500);
    } catch {
      // No clipboard (an old browser or a denied permission): nothing to say.
    }
  };
  const press = async () => {
    if (variant === "share" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url: absolute() });
      } catch {
        // Closed by the reader.
      }
      return;
    }
    await copy();
  };
  const label = variant === "share" ? `Partilhar: ${title}` : "Copiar a ligação do episódio";
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={() => void press()}
        aria-label={label}
        title={variant === "share" ? "Partilhar" : "Copiar ligação"}
        className={`flex items-center justify-center rounded-full border border-line hover:bg-surface ${variant === "share" ? "size-7 rounded-lg" : "size-9"}`}
      >
        {variant === "share" ? <ShareIcon /> : <LinkIcon />}
      </button>
      <span
        role="status"
        className="pointer-events-none absolute left-full top-1/2 ml-2 -translate-y-1/2 whitespace-nowrap font-mono text-[11px] text-muted"
      >
        {done ? "Ligação copiada" : ""}
      </span>
    </span>
  );
}

const ShareIcon = () => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className="size-3.5"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 15V4M8 8l4-4 4 4M5 12v7h14v-7" />
  </svg>
);
const LinkIcon = () => (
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
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);
