import { Term } from "@/components/Glossary";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { DeputyPortrait } from "@/components/DeputyProfile";
import { Feed } from "@/components/Feed";
import { AsOf } from "@/components/AsOf";
import { PartyHemicycle } from "@/components/PartyHemicycle";
import { PartyInitiatives } from "@/components/PartyInitiatives";
import { LeaderCheck, LeaderSince, leadersOf } from "@/components/PartyLeader";
import { PartyLogo } from "@/components/PartyLogo";
import { PartyVoteSummary } from "@/components/PartyVoteSummary";
import { PartyProfile } from "@/components/PartyProfile";
import { PartyVotes } from "@/components/PartyVotes";
import { loadFeed } from "@/lib/api/feed";
import { NEWEST } from "@/lib/feedFilter";
import {
  FEED_PAGE_SIZE,
  getElections,
  getInitiatives,
  getParliament,
  getParties,
  getPartyOverview,
  getPartyStandings,
} from "@/lib/api/client";
import { formatNumber, formatPercent } from "@/lib/format";
import { partyLeaders } from "@/lib/parliament";
import { getPartyVotes, getPartyVoteSummary } from "@/lib/api/partyVotes";
import { electionListsLabel, findPartyByParam, partyPath } from "@/lib/parties";
import { getPartyProfile } from "@/lib/partyProfiles";
import type { DeputySummary, Election, Parliament, Party, PartyLeader, PartyStanding } from "@/lib/types";
import { breadcrumbs, clipSentences, jsonLd, OG_BASE, partyLd } from "@/lib/seo";

type Props = { params: Promise<{ name: string }>; searchParams: Promise<{ ver?: string | string[] }> };

const TABS = [
  { value: "noticias", label: "Notícias" },
  { value: "deputados", label: "Deputados" },
  { value: "iniciativas", label: "Iniciativas" },
  { value: "votacoes", label: "Votações" },
] as const;
type Tab = (typeof TABS)[number]["value"];

/** The party behind the address; `parties` null when the API can't list them right now (not the same as unknown). */
async function resolveParty(param: string) {
  const parties = await getParties().catch(() => null);
  return { parties, party: parties ? findPartyByParam(parties, param) : null };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { parties, party } = await resolveParty((await params).name);
  if (!parties) return { title: "Partidos" };
  if (!party) return { title: "Partido não encontrado" };
  const title = `${party.acronym}: ${party.name}`;
  return {
    title,
    description: clipSentences(getPartyProfile(party.slug)?.summary ?? `As últimas notícias sobre ${party.name}.`),
    alternates: { canonical: partyPath(party.slug) },
    openGraph: { ...OG_BASE, title, url: partyPath(party.slug) },
  };
}

const tabPath = (slug: string, tab: Tab) => (tab === "noticias" ? partyPath(slug) : `${partyPath(slug)}?ver=${tab}`);

export default async function PartyPage({ params, searchParams }: Props) {
  await connection();
  // What every party page needs starts at once, alongside finding the party, instead of after it.
  const shared = Promise.all([
    // The party page works without Parliament or election data; those parts just aren't shown.
    getParliament().catch(() => null),
    getPartyStandings(),
    // The leaders the API curates (the same request as the standings); without it, the posts in deputies' records.
    getPartyOverview().catch(() => null),
    getElections("legislativas").catch((): Election[] => []),
  ]);
  // Not awaited if the party doesn't exist: keeps Node from reporting a failure nobody waited for.
  shared.catch(() => {});
  const [{ name }, { ver }] = await Promise.all([params, searchParams]);
  const { parties, party } = await resolveParty(name);
  // The API down: a calm page, not «não encontrado» nor an error (this page is drawn per request, never kept).
  if (!parties) {
    return (
      <p className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">
        Esta página ainda não está disponível. Volta em breve.
      </p>
    );
  }
  if (!party) notFound();
  // Old links such as /partido/l keep working and move to the current address.
  if (name !== party.slug) permanentRedirect(`${partyPath(party.slug)}${typeof ver === "string" ? `?ver=${encodeURIComponent(ver)}` : ""}`);

  // The news tab (the usual one) doesn't depend on the seats, so its news start loading now too. The same feed as the
  // front page (stories with Importa when they're on), only this party's.
  // Null when the news can't be loaded right now: the tab says so calmly.
  const loadNews = () => loadFeed({ party: party.slug, limit: FEED_PAGE_SIZE }, NEWEST).catch(() => null);
  const news = !ver || ver === "noticias" ? loadNews() : null;
  const [parliament, standings, overview, legislativas] = await shared;
  const seats = parliament?.groups.find((group) => group.party.slug === party.slug)?.seats ?? 0;
  // Tabs about Parliament only exist for parties with deputies.
  const tabs = seats > 0 ? TABS : TABS.filter((tab) => tab.value === "noticias");
  const tab: Tab = tabs.find((item) => item.value === ver)?.value ?? "noticias";

  const deputies = parliament ? sortDeputies(parliament.deputies, party.slug) : [];
  const curated = leadersOf(overview?.find((item) => item.slug === party.slug)?.leader ?? null);
  const fromRecords = partyLeaders(deputies, party.slug).leader;
  const leaders: PartyLeader[] =
    curated.length > 0
      ? curated
      : fromRecords
        ? [
            {
              name: fromRecords.deputy.name,
              title: fromRecords.title,
              href: `/deputados/${fromRecords.deputy.id}`,
              since: null,
              sinceSource: null,
              verified: null,
              disputed: null,
            },
          ]
        : [];

  const [page, initiatives, votes, votePage] = await Promise.all([
    tab === "noticias" ? (news ?? loadNews()) : null,
    seats > 0 && (tab === "noticias" || tab === "iniciativas") ? getInitiatives({ party: party.slug }).catch(() => null) : null,
    seats > 0 ? getPartyVoteSummary(party.slug).catch(() => null) : null,
    // The votes in the page's HTML: the first 20 on their tab, the latest 3 beside the news.
    seats > 0 && (tab === "votacoes" || tab === "noticias")
      ? getPartyVotes(party.slug, { page: 1, limit: tab === "votacoes" ? 20 : 3 }).catch(() => null)
      : null,
  ]);

  const profile = getPartyProfile(party.slug);
  const election = legislativas.find((item) => item.imported) ?? null;
  const standing = standings[party.slug];
  // A card for the numbers only when there is more than the founding year, which otherwise goes under the summary.
  const hasFactsCard = seats > 0 || Boolean(election && standing && standing.votes > 0);

  return (
    <div data-wide className="@container">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd([
            partyLd({
              path: partyPath(party.slug),
              name: party.name,
              acronym: party.acronym,
              website: party.website,
              description: getPartyProfile(party.slug)?.summary ?? null,
            }),
            breadcrumbs([
              { name: "Partidos", path: "/partidos" },
              { name: party.acronym, path: partyPath(party.slug) },
            ]),
          ]),
        }}
      />
      <nav aria-label="Caminho" className="mb-4 flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
        <Link href="/partidos" className="hover:text-ink hover:underline">
          ← Partidos
        </Link>
      </nav>
      <header className="grid items-start gap-8 @4xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          <div className="flex items-center gap-5">
            <span className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-sm ring-1 ring-line sm:size-24">
              <PartyLogo slug={party.slug} acronym={party.acronym} size={72} />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-xs uppercase tracking-widest text-muted">
                <span className="font-bold text-ink">{party.acronym}</span> ·{" "}
                {seats > 0 ? "com assento parlamentar" : "sem assento parlamentar"}
              </p>
              <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{party.name}</h1>
              <div className="mt-3 flex flex-wrap gap-2">
                {party.website && (
                  <a href={party.website} target="_blank" rel="noopener noreferrer" className={pill}>
                    Site oficial <span aria-hidden="true">↗</span>
                    <span className="sr-only"> (abre num novo separador)</span>
                  </a>
                )}
                {seats > 0 && (
                  <Link href={tabPath(party.slug, "deputados")} className={pill}>
                    Ver {seats === 1 ? "o deputado" : `os ${seats} deputados`} <span aria-hidden="true">→</span>
                  </Link>
                )}
                <Link href={`/forum/${party.slug}`} className={pill}>
                  Fórum do {party.acronym} <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </div>
          {profile && <PartyProfile profile={profile} withFounded={!hasFactsCard} />}
          {votes && <PartyVoteSummary acronym={party.acronym} summary={votes} href={tabPath(party.slug, "votacoes")} />}
        </div>
        {hasFactsCard && (
          <FactsCard
            party={party}
            parliament={seats > 0 ? parliament : null}
            seats={seats}
            standing={standing}
            election={election}
            founded={profile?.founded ?? null}
            leaders={leaders}
          />
        )}
      </header>

      {tabs.length > 1 && (
        <nav aria-label={`Secções do ${party.acronym}`} className="mt-10 border-b border-line">
          <ul className="-mb-px flex gap-6 overflow-x-auto [scrollbar-width:none]">
            {tabs.map((item) => (
              <li key={item.value} className="shrink-0">
                <Link
                  href={tabPath(party.slug, item.value)}
                  aria-current={tab === item.value ? "page" : undefined}
                  scroll={false}
                  className={`flex items-center gap-2 border-b-2 py-3 font-mono text-sm font-bold ${
                    tab === item.value ? "border-ink" : "border-transparent text-muted hover:text-ink"
                  }`}
                >
                  {item.label}
                  {item.value === "deputados" && (
                    <span className="rounded-full bg-surface px-1.5 font-normal text-xs text-muted">{seats}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className={tabs.length > 1 ? "mt-8" : "mt-10"}>
        {tab === "noticias" && !page && (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">
            As notícias estarão disponíveis em breve.
          </p>
        )}
        {tab === "noticias" && page && (
          <div className="grid items-start gap-8 @4xl:grid-cols-[minmax(0,1fr)_17rem]">
            <section aria-label={`Notícias sobre o ${party.acronym}`} className="min-w-0">
              <Feed key={party.slug} partySlug={party.slug} initialPage={page} />
            </section>
            {seats > 0 && (
              <aside aria-label={`Resumo do ${party.acronym} no Parlamento`} className="hidden flex-col gap-5 @4xl:flex">
                <SidePanel title="Deputados" more={{ href: tabPath(party.slug, "deputados"), label: `Ver os ${seats}` }}>
                  <Faces deputies={deputies} />
                </SidePanel>
                {votes && (
                  <SidePanel title="Como votou" more={{ href: tabPath(party.slug, "votacoes"), label: "Todas" }}>
                    <PartyVotes slug={party.slug} acronym={party.acronym} compact initialPage={votePage} />
                  </SidePanel>
                )}
                <SidePanel title="Iniciativas" more={{ href: tabPath(party.slug, "iniciativas"), label: "Todas" }}>
                  <PartyInitiatives slug={party.slug} acronym={party.acronym} initialPage={initiatives} compact />
                </SidePanel>
              </aside>
            )}
          </div>
        )}
        {tab === "deputados" && <DeputyGrid deputies={deputies} party={party} />}
        {tab === "iniciativas" && (
          <section aria-label={`Iniciativas do ${party.acronym}`}>
            <PartyInitiatives slug={party.slug} acronym={party.acronym} initialPage={initiatives} />
          </section>
        )}
        {tab === "votacoes" && (
          <section aria-label={`Votações do ${party.acronym}`}>
            <p className="mb-4 text-sm text-muted">
              O Parlamento regista os votos por bancada: aqui está o sentido de voto da bancada do {party.acronym} nas votações que decidem
              uma iniciativa (na <Term id="generalidade">generalidade</Term> e <Term id="votação final global">votação final global</Term>).
              Quando parte da bancada votou de outra forma, é assinalado.
            </p>
            <PartyVotes slug={party.slug} acronym={party.acronym} summary={votes} initialPage={votePage} />
          </section>
        )}
      </div>
    </div>
  );
}

const pill = "inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 font-mono text-xs font-bold hover:bg-surface";

/** The leader first, then the bench leader, then by name. */
function sortDeputies(deputies: readonly DeputySummary[], slug: string): DeputySummary[] {
  const { leader, benchLeader } = partyLeaders(deputies, slug);
  const rank = (deputy: DeputySummary) => (deputy === leader?.deputy ? 0 : deputy === benchLeader ? 1 : 2);
  return deputies
    .filter((deputy) => deputy.partySlug === slug)
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "pt", { sensitivity: "base" }));
}

/** "Presidente do CHEGA" → "Presidente". */
const leaderLabel = (title: string) => title.replace(/\s+d[oa]s?\s.*$/, "");

function FactsCard({
  party,
  parliament,
  seats,
  standing,
  election,
  founded,
  leaders,
}: {
  party: Party;
  parliament: Parliament | null;
  seats: number;
  standing: PartyStanding | undefined;
  election: Election | null;
  founded: number | null;
  /** The leader, then whoever shares the post, each under its own title. */
  leaders: PartyLeader[];
}) {
  const voted = election && standing && standing.votes > 0 && (standing.validPct !== null || standing.coalition);
  const facts: { key: string; label: ReactNode; value: ReactNode; wide?: boolean }[] = [];
  if (voted) {
    facts.push({
      key: "election",
      label: election.name,
      value: (
        <>
          {formatPercent(standing.validPct)}
          {standing.coalition && " "}
          {standing.coalition && <span className="block font-normal text-xs text-muted">em coligação</span>}
        </>
      ),
    });
  }
  if (founded) facts.push({ key: "founded", label: "Fundado em", value: founded });
  for (const leader of leaders) {
    facts.push({
      key: `leader-${leader.name}`,
      label: (
        <>
          {leader.title ? leaderLabel(leader.title) : "Líder"}
          <LeaderSince leader={leader} />
        </>
      ),
      value: (
        <>
          {leader.href ? (
            <Link href={leader.href} className="hover:underline">
              {leader.name}
            </Link>
          ) : (
            leader.name
          )}
          {/* Once, under the first: the check and any dispute are about the post, shared by co-leaders. */}
          {leader === leaders[0] && (
            <div className="font-sans font-normal">
              <LeaderCheck leader={leader} />
            </div>
          )}
        </>
      ),
    });
  }
  if (voted)
    facts.push({
      key: "votes",
      label: "Votos",
      // A coalition's votes are its lists' together: say which lists, as "AD (PPD/PSD.CDS-PP + lista dos Açores): 2 008 437 votos".
      value:
        standing.coalition && standing.lists.length > 0 ? (
          <>
            <span className="font-normal">{electionListsLabel(standing.lists)}:</span> {formatNumber(standing.votes)} votos
          </>
        ) : (
          formatNumber(standing.votes)
        ),
      wide: standing.coalition && standing.lists.length > 0,
    });
  if (!parliament && facts.length === 0) return null;

  const total = parliament?.seatMap.seats.length ?? 230;
  const list = facts.length > 0 && (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      {facts.map((fact) => (
        <div key={fact.key} className={`flex min-w-0 flex-col-reverse ${fact.wide ? "col-span-2" : ""}`}>
          <dd className="font-mono text-sm font-bold">{fact.value}</dd>
          <dt className="font-mono text-xs text-muted">{fact.label}</dt>
        </div>
      ))}
    </dl>
  );
  return (
    <section
      aria-label={parliament ? `${party.acronym} no Parlamento` : `${party.acronym} em números`}
      className="@container/card rounded-2xl border border-line bg-surface/40 p-5"
    >
      {parliament ? (
        <>
          <div className="flex items-baseline justify-between gap-3 font-mono text-xs">
            <h2 className="font-bold uppercase tracking-widest">No Parlamento</h2>
            <span className="text-muted">
              {parliament.legislature} <Term id="legislatura">Legislatura</Term>
            </span>
          </div>
          {/* Narrow (beside the text): one column. Wide (below it, on smaller screens): the chamber beside the numbers. */}
          <div className="grid gap-4 @lg/card:grid-cols-[minmax(0,18rem)_1fr] @lg/card:items-center @lg/card:gap-8">
            <div>
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                <span className="text-5xl font-bold leading-none">{seats}</span>
                <span className="whitespace-nowrap font-mono text-sm text-muted">
                  de {total} lugares · {Math.round((seats / total) * 100)}%
                </span>
              </p>
              <div className="mt-4">
                <PartyHemicycle seatMap={parliament.seatMap} slug={party.slug} />
              </div>
            </div>
            {list && <div className="border-t border-line pt-4 @lg/card:border-0 @lg/card:pt-0">{list}</div>}
          </div>
        </>
      ) : (
        list
      )}
      <AsOf value={standing?.asOf ?? null} className="mt-4" />
    </section>
  );
}

function SidePanel({ title, more, children }: { title: string; more: { href: string; label: string }; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line p-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-mono text-xs font-bold uppercase tracking-widest">{title}</h2>
        <Link href={more.href} scroll={false} className="shrink-0 whitespace-nowrap font-mono text-xs text-link underline">
          {more.label} <span aria-hidden="true">→</span>
        </Link>
      </div>
      {children}
    </section>
  );
}

/** The first few faces, overlapping, and how many more there are. */
function Faces({ deputies }: { deputies: DeputySummary[] }) {
  const shown = deputies.slice(0, 6);
  const rest = deputies.length - shown.length;
  return (
    <>
      <ul className="flex -space-x-1.5">
        {shown.map((deputy) => (
          <li key={deputy.id}>
            <Link href={`/deputados/${deputy.id}`} title={deputy.name} className="block rounded-full">
              <DeputyPortrait deputy={deputy} size="xs" />
              <span className="sr-only">{deputy.name}</span>
            </Link>
          </li>
        ))}
        {rest > 0 && (
          <li className="flex size-9 items-center justify-center rounded-full bg-ink font-mono text-[11px] font-bold text-paper">
            +{rest}
          </li>
        )}
      </ul>
    </>
  );
}

/** A post short enough for a card ("Líder do grupo parlamentar"), not a committee's full name. */
const shortPost = (deputy: DeputySummary) => deputy.role ?? deputy.positions.find((position) => position.length <= 50) ?? null;

function DeputyGrid({ deputies, party }: { deputies: DeputySummary[]; party: Party }) {
  return (
    <section aria-label={`Deputados do ${party.acronym}`}>
      <ul className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-3">
        {deputies.map((deputy) => (
          <li key={deputy.id}>
            <Link
              href={`/deputados/${deputy.id}`}
              className="flex h-full items-center gap-4 rounded-2xl border border-line p-4 hover:bg-surface"
            >
              <DeputyPortrait deputy={deputy} size="sm" />
              <span className="min-w-0">
                <span className="block font-bold leading-snug">{deputy.name}</span>
                <span className="block font-mono text-xs text-muted">{deputy.constituency}</span>
                {shortPost(deputy) && <span className="block text-xs text-muted">{shortPost(deputy)}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-6 font-mono text-xs">
        <Link href={`/parlamento?partido=${party.slug}`} className="text-link underline">
          Ver a bancada no hemiciclo
        </Link>
      </p>
    </section>
  );
}
