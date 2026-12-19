import type { Metadata } from "next";
import Link from "next/link";
import { LeaderCheck, LeaderSince, leadersOf } from "@/components/PartyLeader";
import { PartyLogo } from "@/components/PartyLogo";
import { calmly, getParliament, getPartyOverview, keepsCalm } from "@/lib/api/client";
import { formatPercent } from "@/lib/format";
import { NON_ATTACHED, NON_ATTACHED_GROUP, partyColor } from "@/lib/parliament";
import { partyPath } from "@/lib/parties";
import type { DeputySummary, PartyOverview } from "@/lib/types";

export const metadata: Metadata = {
  title: "Partidos",
  description:
    "Os partidos políticos portugueses: quem os lidera, quantos deputados têm, quantos votos tiveram nas últimas legislativas, e as suas notícias.",
  alternates: { canonical: "/partidos" },
};

/** The same for everyone: kept 5 minutes by Next and Cloudflare. */
export const revalidate = 300;

/** Null when the API has none, so the page can say so calmly; down, the error page, which isn't kept. */
async function loadParties(): Promise<PartyOverview[] | null> {
  try {
    return await getPartyOverview();
  } catch (error) {
    if (keepsCalm(error)) return null;
    throw error;
  }
}

const byName = (a: PartyOverview, b: PartyOverview) => a.acronym.localeCompare(b.acronym, "pt", { sensitivity: "base" });

export default async function PartiesPage() {
  const [parties, parliament] = await Promise.all([loadParties(), getParliament().catch(calmly(null))]);
  // Deputies outside any group aren't a party: their own card, after the parties (parties-api.md).
  const nonAttached = (parliament?.deputies ?? []).filter((deputy) => deputy.group === NON_ATTACHED_GROUP);
  // The API already sends the most seats first; those without seats are listed by name.
  const seated = (parties ?? []).filter((party) => party.seats > 0);
  const others = (parties ?? []).filter((party) => party.seats === 0).sort(byName);

  return (
    <div data-wide>
      <header className="mb-8">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-muted">Partidos políticos</p>
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">
          <span className="bg-[linear-gradient(transparent_55%,var(--marker)_55%,var(--marker)_92%,transparent_92%)] px-1">Partidos</span>
        </h1>
        <p className="mt-2 max-w-2xl leading-relaxed text-muted">
          Quem os lidera, quantos deputados têm e como votaram neles nas últimas legislativas. Carrega num partido para ver as notícias, as
          votações no Parlamento e o fórum.
        </p>
      </header>

      {!parties ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">Não foi possível carregar os partidos.</p>
      ) : (
        <>
          {seated.length > 0 && (
            <section aria-labelledby="com-deputados">
              <h2 id="com-deputados" className="mb-4 border-b-2 border-ink pb-2 font-mono text-sm font-bold uppercase tracking-widest">
                No Parlamento
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {seated.map((party) => (
                  <li key={party.slug}>
                    <PartyCard party={party} />
                  </li>
                ))}
                {nonAttached.length > 0 && (
                  <li>
                    <NonAttachedCard deputies={nonAttached} />
                  </li>
                )}
              </ul>
            </section>
          )}

          {others.length > 0 && (
            <section aria-labelledby="sem-deputados" className="mt-12">
              <h2 id="sem-deputados" className="mb-4 border-b-2 border-ink pb-2 font-mono text-sm font-bold uppercase tracking-widest">
                Sem deputados
              </h2>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {others.map((party) => (
                  <li key={party.slug}>
                    <Link
                      prefetch={false}
                      href={partyPath(party.slug)}
                      className="flex items-center gap-3 rounded-xl border border-line p-3 hover:bg-surface"
                    >
                      <PartyLogo slug={party.slug} acronym={party.acronym} size={28} />
                      <span className="min-w-0">
                        <span className="block font-mono text-xs font-bold">{party.acronym}</span>
                        <span className="block truncate text-sm text-muted">{party.name}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** "28,0% nas legislativas de 2025", or the coalition's share, said as such and never added up. */
function electionLine(election: PartyOverview["lastElection"]): string | null {
  if (!election) return null;
  const year = election.id.match(/\d{4}/)?.[0];
  const share = formatPercent(election.validPct);
  if (!share) return null;
  return election.coalition
    ? `${share} em coligação, nas legislativas${year ? ` de ${year}` : ""}`
    : `${share} nas legislativas${year ? ` de ${year}` : ""}`;
}

function PartyCard({ party }: { party: PartyOverview }) {
  const election = electionLine(party.lastElection);
  const leaders = leadersOf(party.leader);
  return (
    <article
      className="relative flex h-full flex-col rounded-2xl border border-line p-5 hover:bg-surface"
      style={{ boxShadow: `inset 0 4px 0 ${partyColor(party.slug)}` }}
    >
      <div className="flex items-center gap-3">
        <PartyLogo slug={party.slug} acronym={party.acronym} size={44} />
        <div className="min-w-0">
          <h3 className="font-mono text-lg font-bold leading-tight">
            {/* The whole card opens the party; the leaders' links and the date's source sit above it. */}
            <Link prefetch={false} href={partyPath(party.slug)} className="after:absolute after:inset-0">
              {party.acronym}
            </Link>
          </h3>
          <p className="text-sm leading-snug text-muted">{party.name}</p>
        </div>
      </div>

      <p className="mt-4">
        <span className="text-3xl font-bold">{party.seats}</span>{" "}
        <span className="text-sm text-muted">{party.seats === 1 ? "deputado" : "deputados"}</span>
      </p>
      {election && <p className="font-mono text-xs text-muted">{election}</p>}
      {party.governmentMembers > 0 && (
        <p className="font-mono text-xs text-muted">
          No Governo: {party.governmentMembers === 1 ? "pelo menos 1 membro" : `pelo menos ${party.governmentMembers} membros`}
        </p>
      )}

      {leaders.length > 0 && (
        <div className="mt-auto border-t border-line pt-3">
          {/* Two who share the post sit side by side, each under the title; one under the other on phones. */}
          <div className={`grid gap-3 text-sm ${leaders.length > 1 ? "sm:grid-cols-2" : ""}`}>
            {leaders.map((leader) => (
              <p key={leader.name} className="min-w-0">
                <span className="block font-mono text-xs text-muted">
                  {leader.title ?? "Líder"}
                  <LeaderSince leader={leader} className="relative z-10" />
                </span>
                {leader.href ? (
                  <Link
                    prefetch={false}
                    href={leader.href}
                    className="relative z-10 font-bold underline decoration-line underline-offset-2 hover:decoration-ink"
                  >
                    {leader.name}
                  </Link>
                ) : (
                  <span className="font-bold">{leader.name}</span>
                )}
              </p>
            ))}
          </div>
          <LeaderCheck leader={leaders[0]!} linkClassName="relative z-10" />
        </div>
      )}
    </article>
  );
}

/** The deputies outside any group: not a party, so no party page; each name opens the deputy. */
function NonAttachedCard({ deputies }: { deputies: DeputySummary[] }) {
  return (
    <article
      aria-labelledby="nao-inscritos"
      className="flex h-full flex-col rounded-2xl border border-line p-5"
      style={{ boxShadow: `inset 0 4px 0 ${partyColor(NON_ATTACHED.slug)}` }}
    >
      <h3 id="nao-inscritos" className="font-mono text-lg font-bold leading-tight">
        {NON_ATTACHED.acronym}
      </h3>
      <p className="text-sm leading-snug text-muted">Sem grupo parlamentar</p>
      <p className="mt-4">
        <span className="text-3xl font-bold">{deputies.length}</span>{" "}
        <span className="text-sm text-muted">{deputies.length === 1 ? "deputado" : "deputados"}</span>
      </p>
      <p className="mt-1 text-sm leading-snug text-muted">Não pertencem a nenhum grupo parlamentar. Mantêm o lugar, o voto e o mandato.</p>
      <ul className="mt-auto flex flex-col gap-1 border-t border-line pt-3 text-sm">
        {deputies.map((deputy) => (
          <li key={deputy.id}>
            <Link
              prefetch={false}
              href={`/deputados/${deputy.id}`}
              className="font-bold underline decoration-line underline-offset-2 hover:decoration-ink"
            >
              {deputy.name}
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
