import { outletClick } from "@/lib/analytics";
import { archivedLink, archiveLabel, archiveNote, archiveTitle } from "@/lib/archive";
import type { LinkArchive } from "@/lib/types";

/** The quiet note on a link that now opens an archived copy: «(arquivo · 16 dez 2026)», explained on hover. */
export function ArchiveNote({ date, className = "" }: { date: string | null; className?: string }) {
  return (
    <span title={archiveTitle(date)} className={`font-normal text-muted ${className}`}>
      ({archiveNote(date)})
    </span>
  );
}

/** «arquivo»: the archived copy beside the original link ("always" mode). Small, never louder than the original. */
export function ArchiveCopyLink({
  copy,
  title,
  className = "",
}: {
  copy: { href: string; date: string | null };
  title: string;
  className?: string;
}) {
  return (
    <a
      href={copy.href}
      target="_blank"
      rel="nofollow noopener noreferrer"
      aria-label={`${archiveLabel(title, copy.date)} (abre num novo separador)`}
      className={`font-mono text-xs text-muted underline underline-offset-4 hover:text-ink ${className}`}
    >
      arquivo
    </a>
  );
}

/**
 * A card's way to the outlet («Ler em Público ↗»): the original, or its archived copy when it's gone (with the note),
 * or «Indisponível em Público» when it's gone with no copy. Nothing without a URL.
 */
export function ReadOnLink({
  url,
  archive,
  label,
  source,
  title,
  where,
  className,
}: {
  url: string | null;
  archive: LinkArchive | null | undefined;
  label: string;
  source: string;
  title: string;
  where: string;
  className: string;
}) {
  const outlet = archivedLink(url, archive);
  if (!outlet) return null;
  if (outlet.kind === "unavailable") return <span className={`${className} no-underline`}>Indisponível em {source}</span>;
  return (
    <span className={`${className} no-underline`}>
      <a
        href={outlet.href}
        target="_blank"
        rel={outlet.kind === "copy" ? "nofollow noopener noreferrer" : "noopener noreferrer"}
        {...outletClick(url, where)}
        className="underline underline-offset-4 hover:text-ink"
      >
        {label}
        <span aria-hidden="true"> ↗</span>
        {outlet.kind === "copy" && (
          <>
            {" "}
            <ArchiveNote date={outlet.date} />
          </>
        )}
        <span className="sr-only"> (abre num novo separador)</span>
      </a>
      {outlet.kind === "original" && outlet.copy && (
        <>
          {" · "}
          <ArchiveCopyLink copy={outlet.copy} title={title} />
        </>
      )}
    </span>
  );
}

const READ_BUTTON = "shrink-0 rounded-lg border border-line px-2.5 py-1 font-mono text-xs font-bold";

/** The small «Ler ↗» beside each outlet in «Como cada um contou»: «Arquivo ↗» to the copy when it's gone, «Indisponível» with none. */
export function ReadButton({
  url,
  archive,
  source,
  title,
  where,
}: {
  url: string | null;
  archive: LinkArchive | null | undefined;
  source: string;
  title: string;
  where: string;
}) {
  const outlet = archivedLink(url, archive);
  if (!outlet) return null;
  if (outlet.kind === "unavailable")
    return (
      <span className={`${READ_BUTTON} border-dashed font-normal text-muted`}>
        Indisponível<span className="sr-only"> em {source}</span>
      </span>
    );
  if (outlet.kind === "copy")
    return (
      <a
        href={outlet.href}
        target="_blank"
        rel="nofollow noopener noreferrer"
        {...outletClick(url, where)}
        title={archiveTitle(outlet.date)}
        aria-label={`${archiveLabel(title, outlet.date)}: já não está disponível em ${source} (abre num novo separador)`}
        className={`${READ_BUTTON} hover:bg-surface`}
      >
        Arquivo <span aria-hidden="true">↗</span>
      </a>
    );
  const read = (
    <a
      href={outlet.href}
      target="_blank"
      rel="noopener noreferrer"
      {...outletClick(url, where)}
      aria-label={`Ler em ${source} (abre num novo separador)`}
      className={`${READ_BUTTON} hover:bg-surface`}
    >
      Ler <span aria-hidden="true">↗</span>
    </a>
  );
  if (!outlet.copy) return read;
  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      {read}
      <ArchiveCopyLink copy={outlet.copy} title={title} />
    </span>
  );
}
