import type { PartyLeader } from "@/lib/types";
import { formatMonthYear } from "@/lib/format";

/** The party's leader, then whoever shares the post (Livre's two spokespeople). */
export const leadersOf = (leader: (PartyLeader & { coLeaders: PartyLeader[] }) | null): PartyLeader[] =>
  leader ? [leader, ...leader.coLeaders] : [];

/**
 * " desde maio de 2022", the date linking to the report that gives it. Nothing when no source gives the day: a date is
 * never shown without its source.
 */
export function LeaderSince({ leader, className = "" }: { leader: PartyLeader; className?: string }) {
  const when = formatMonthYear(leader.since);
  if (!when || !leader.sinceSource) return null;
  return (
    <>
      {" "}
      desde{" "}
      <a
        href={leader.sinceSource}
        target="_blank"
        rel="noopener noreferrer"
        className={`underline decoration-line underline-offset-2 hover:decoration-ink ${className}`}
      >
        {when}
        <span className="sr-only"> (abre noutra janela)</span>
      </a>
    </>
  );
}
