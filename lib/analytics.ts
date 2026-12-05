/**
 * Named events for Umami (lib/umami.ts): totals of what readers do, never who. Details are labels and ids (which story,
 * which board, which outlet), never personal data. Writes (a comment, a sign-up) are tracked with `track` once the API
 * has said yes; plain presses (▶, a link out) carry `umamiEvent` attributes, which Umami's script counts on click.
 * Without Umami (not set up, blocked, Do Not Track) both do nothing.
 */

type Detail = string | number | boolean | null | undefined;
type Details = Record<string, Detail>;

declare global {
  interface Window {
    umami?: { track: (name: string, data?: Record<string, string | number | boolean>) => void };
  }
}

const filled = (details: Details) =>
  Object.fromEntries(Object.entries(details).filter((entry): entry is [string, string | number | boolean] => entry[1] != null));

/** An event that happened: send after the API's answer, not on the press. */
export function track(name: string, details?: Details) {
  try {
    window.umami?.track(name, details ? filled(details) : undefined);
  } catch {
    // Statistics never get in the reader's way.
  }
}

const WAIT_STEP = 250;
const WAIT_TRIES = 40;

/**
 * An event as a page opens (a sign-up page viewed): Umami's script is deferred and may not be there yet, so this waits
 * for it, up to 10 seconds, then sends once. Without it (blocked, not set up) it gives up quietly.
 */
export function trackWhenReady(name: string, details?: Details) {
  let tries = 0;
  const attempt = () => {
    if (window.umami) return track(name, details);
    if (++tries < WAIT_TRIES) setTimeout(attempt, WAIT_STEP);
  };
  attempt();
}

/** A page to report where someone came from: the path only, never its query (a search may hold what they typed). */
export const pathOnly = (path: string) => path.split(/[?#]/)[0] || "/";

/** Attributes for a button or link, counted by Umami when pressed: `<a {...umamiEvent("outlet-click", { domain })}>`. */
export function umamiEvent(name: string, details: Details = {}): Record<string, string> {
  const attributes: Record<string, string> = { "data-umami-event": name };
  for (const [key, value] of Object.entries(filled(details))) attributes[`data-umami-event-${key}`] = String(value);
  return attributes;
}

/** A link out to a news outlet: its domain ("publico.pt") and where on the site the link was. */
export function outletClick(url: string | null | undefined, where: string): Record<string, string> {
  let domain: string | null = null;
  try {
    domain = url ? new URL(url).hostname.replace(/^www\./, "") : null;
  } catch {
    domain = null;
  }
  return umamiEvent("outlet-click", { domain, where });
}
