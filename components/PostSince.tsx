import { formatMonthYear, formatTenure } from "@/lib/format";

/**
 * " desde julho de 2026 (4 meses)": when a post began, the date linking to the source that gives it, and how long it
 * has been held. Nothing without a date and its source: a date is never shown without one.
 */
export function PostSince({ dated, today }: { dated: { since: string; source: string } | undefined; today: Date }) {
  const when = formatMonthYear(dated?.since);
  if (!dated || !when) return null;
  const tenure = formatTenure(dated.since, today);
  return (
    <>
      {" "}
      desde{" "}
      <a
        href={dated.source}
        target="_blank"
        rel="noopener noreferrer"
        className="underline decoration-line underline-offset-2 hover:decoration-ink"
      >
        {when}
        <span className="sr-only"> (abre noutra janela)</span>
      </a>
      {tenure && <span className="text-muted"> ({tenure})</span>}
    </>
  );
}
