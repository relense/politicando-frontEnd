import { formatLongDate } from "@/lib/format";
import type { LinkArchive } from "@/lib/types";

export type { LinkArchive };

/**
 * How links to outside pages use their web archive copies (the backend's docs/archive.md):
 * - "fallback": the original, unless our check found it gone; then its archived copy, or no link at all.
 * - "always": the original with a small «arquivo» link to its copy beside it; when gone, the copy alone.
 * The owner hasn't picked one yet: switch here.
 */
export const ARCHIVE_LINKS_MODE: "fallback" | "always" = "fallback";

export type ArchivedLink =
  /** The original link; `copy` is shown beside it in "always" mode. */
  | { kind: "original"; href: string; copy: { href: string; date: string | null } | null }
  /** The original is gone: its archived copy in its place. */
  | { kind: "copy"; href: string; date: string | null }
  /** The original is gone and nothing was archived: no link. */
  | { kind: "unavailable" };

/** Arquivo.pt for a Portuguese site, the Wayback Machine for the rest; the other one when that has no copy. */
function copyOf(url: string, archive: LinkArchive): string | null {
  let portuguese = false;
  try {
    portuguese = new URL(url).hostname.endsWith(".pt");
  } catch {}
  return portuguese ? (archive.arquivoPt ?? archive.wayback) : (archive.wayback ?? archive.arquivoPt);
}

export function archivedLink(
  url: string | null,
  archive: LinkArchive | null | undefined,
  mode: "fallback" | "always" = ARCHIVE_LINKS_MODE,
): ArchivedLink | null {
  if (!url) return null;
  if (!archive) return { kind: "original", href: url, copy: null };
  const copy = copyOf(url, archive);
  if (archive.status === "broken") return copy ? { kind: "copy", href: copy, date: archive.archivedAt } : { kind: "unavailable" };
  return { kind: "original", href: url, copy: mode === "always" && copy ? { href: copy, date: archive.archivedAt } : null };
}

/** «16 dez 2026». */
function shortDate(value: string | null): string | null {
  const long = formatLongDate(value);
  const match = long?.match(/^(\d+) de (\p{L}{3})\p{L}* de (\d{4})$/u);
  return match ? `${match[1]} ${match[2]} ${match[3]}` : null;
}

/** The quiet note after a link to a copy: «arquivo · 16 dez 2026». */
export function archiveNote(date: string | null): string {
  const day = shortDate(date);
  return day ? `arquivo · ${day}` : "arquivo";
}

/** Its tooltip, when the copy stands in for a link that's gone. */
export function archiveTitle(date: string | null): string {
  const day = formatLongDate(date);
  return `O link original deixou de funcionar; esta é uma cópia guardada${day ? ` a ${day}` : ""}`;
}

/** What a screen reader hears for the copy's link: «Cópia arquivada de <título>, 16 de dezembro de 2026». */
export function archiveLabel(title: string, date: string | null): string {
  const day = formatLongDate(date);
  return `Cópia arquivada de ${title}${day ? `, ${day}` : ""}`;
}
