import type { PartyLeader } from "@/lib/types";
import { formatLongDate, formatMonthYear } from "@/lib/format";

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

const CHECKED_WHERE = { site: "no site do partido", news: "nas notícias", list: null } as const;

const external = "underline decoration-line underline-offset-2 hover:decoration-ink";

/**
 * Under the leader: a dispute over who leads, with its source (the leader stays shown: they still act as leader), and
 * "Verificado a 1 de dezembro de 2026", linking the party's page or the report that confirmed it.
 */
export function LeaderCheck({ leader, linkClassName = "" }: { leader: PartyLeader; linkClassName?: string }) {
  const at = formatLongDate(leader.verified?.at);
  const where = leader.verified ? CHECKED_WHERE[leader.verified.how] : null;
  if (!at && !leader.disputed) return null;
  return (
    <>
      {leader.disputed && (
        <p className="mt-2 rounded-lg bg-surface px-2.5 py-1.5 text-xs leading-snug">
          {leader.disputed.note}
          {leader.disputed.source && (
            <>
              {" "}
              <a href={leader.disputed.source} target="_blank" rel="noopener noreferrer" className={`${external} ${linkClassName}`}>
                Fonte<span className="sr-only"> (abre noutra janela)</span>
              </a>
            </>
          )}
        </p>
      )}
      {at && (
        <p className="mt-1.5 font-mono text-[11px] text-muted">
          Verificado a {at}
          {where && leader.verified?.source && (
            <>
              {" "}
              <a href={leader.verified.source} target="_blank" rel="noopener noreferrer" className={`${external} ${linkClassName}`}>
                {where}
                <span className="sr-only"> (abre noutra janela)</span>
              </a>
            </>
          )}
        </p>
      )}
    </>
  );
}
