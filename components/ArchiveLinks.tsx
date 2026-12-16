import { archiveLabel, archiveNote, archiveTitle } from "@/lib/archive";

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
