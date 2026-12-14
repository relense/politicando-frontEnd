"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { getInitiative, getParties } from "@/lib/api/client";
import { partyColor } from "@/lib/parliament";
import type { Initiative, LastVotePosition, VotePosition } from "@/lib/types";
import { Term } from "./Glossary";

type Position = VotePosition & { acronym?: string | null };
type Shown = { result: string; unanimous: boolean; favor: Position[]; against: Position[]; abstention: Position[] };

const POSITIONS = [
  { key: "favor", label: "A favor" },
  { key: "against", label: "Contra" },
  { key: "abstention", label: "Abstenção" },
] as const;

/**
 * How the parties voted the last time, in one box: the result, then who voted for, against and abstained. Without the
 * parties (still loading, or not known), just the result.
 */
export function PartyVotes({ vote, acronym }: { vote: Shown; acronym: (position: Position) => string }) {
  return (
    <div
      role="group"
      aria-label="Como votaram os partidos"
      className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line p-2.5 font-mono text-xs"
    >
      <p className="font-bold text-ink">
        {vote.result}
        {vote.unanimous && " por unanimidade"}
      </p>
      {!vote.unanimous && (
        <dl className="contents">
          {POSITIONS.map(({ key, label }) =>
            vote[key].length === 0 ? null : (
              <div key={key} className="flex flex-wrap items-center gap-1.5">
                <dt className="text-muted">{key === "abstention" ? <Term id="abstenção">{label}</Term> : label}</dt>
                <dd className="flex flex-wrap gap-1">
                  {vote[key].map((position) => (
                    <span
                      key={`${position.partySlug}-${position.count}`}
                      className="inline-flex items-center gap-1 rounded-full border border-line px-1.5 py-px text-[11px] font-bold"
                    >
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: partyColor(position.partySlug) }}
                      />
                      {position.count !== null && `${position.count} `}
                      {acronym(position)}
                    </span>
                  ))}
                </dd>
              </div>
            ),
          )}
        </dl>
      )}
    </div>
  );
}

/** True once the element comes near the screen, so a long list doesn't load every card's details at once. */
function useNear(ref: React.RefObject<HTMLElement | null>, wanted: boolean): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!wanted || near || !ref.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setNear(true), { rootMargin: "300px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, wanted, near]);
  return near;
}

const any = (vote: { favor: unknown[]; against: unknown[]; abstention: unknown[] }) =>
  vote.favor.length + vote.against.length + vote.abstention.length > 0;

/**
 * The card's last vote by party. The list sends only the result for now (the parties are asked of the API: see
 * docs/api-handoff.md), so the parties come from the initiative's own page, loaded when the card comes near the screen
 * and shared with its news (the same query). When the list sends them, they're used as they come.
 */
export function LastVoteBox({ initiative }: { initiative: Initiative }) {
  const { lastVote } = initiative;
  const box = useRef<HTMLDivElement>(null);
  const sent = lastVote !== null && any(lastVote);
  const near = useNear(box, lastVote !== null && !lastVote.unanimous && !sent);
  const detail = useQuery({
    queryKey: ["initiative", initiative.id],
    queryFn: () => getInitiative(initiative.id),
    enabled: near,
    staleTime: 5 * 60_000,
  });
  const latest = detail.data?.votes.at(-1);
  const parties = useQuery({
    queryKey: ["parties"],
    queryFn: getParties,
    enabled: sent || latest !== undefined,
    staleTime: 60 * 60_000,
  });
  if (!lastVote) return null;

  const vote: Shown = sent || !latest || !any(latest) ? lastVote : { ...latest, result: lastVote.result, unanimous: lastVote.unanimous };
  const acronyms = new Map((parties.data ?? []).map((party) => [party.slug, party.acronym]));
  const acronym = (position: Position | LastVotePosition) =>
    position.acronym ?? acronyms.get(position.partySlug) ?? position.partySlug.toUpperCase();

  return (
    <div ref={box}>
      <PartyVotes vote={vote} acronym={acronym} />
    </div>
  );
}
