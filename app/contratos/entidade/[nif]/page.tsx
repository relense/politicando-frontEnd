import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { ContractList, ContractsSource, percentOf, Ranking, ShareChart, YearChart } from "@/components/ContractViews";
import { ApiError } from "@/lib/api/client";
import { Term } from "@/components/Glossary";
import {
  byCompetition,
  contractsLabel,
  directAwardTotals,
  formatEurosDetail,
  getContractParty,
  getContractStats,
  getProcedureTotals,
  isNif,
  partySummary,
  share,
  sideYears,
  type ContractPartyDetail,
  type ContractSide,
  type NationalShares,
} from "@/lib/api/contracts";
import { CONSORCIO, VALOR_CONTRATADO } from "@/lib/contractTerms";
import { cpvCategories, mostValue } from "@/lib/cpvCategories";
import { formatNumber, formatPercent } from "@/lib/format";
import { BreadcrumbLd } from "@/components/BreadcrumbLd";

type Props = { params: Promise<{ nif: string }>; searchParams: Promise<{ lado?: string | string[] }> };

/** Each side of a NIF in the contracts: what it's called, who is on the other side, and how the full list filters it. */
const SIDES = {
  comprador: {
    title: "Como comprador",
    counterpartTitle: "Principais fornecedores",
    all: "que adjudicou",
    filter: "entidade",
    shareLabel: "do total comprado",
    meta: "adjudicados",
    what: "O que comprou",
    how: "Como contratou",
  },
  fornecedor: {
    title: "Como fornecedor",
    counterpartTitle: "Principais clientes",
    all: "que ganhou",
    filter: "fornecedor",
    shareLabel: "do total",
    meta: "ganhos",
    what: "O que vendeu",
    how: "Como ganhou",
  },
} as const;
type SideKey = keyof typeof SIDES;

/** Below this many contracts, shares and charts say little: the summary and the list only. */
const FEW = 5;

/**
 * The national benchmark, from the overview's own totals and grouping: direct awards (simplified ones included), and
 * the wider "pouca ou nenhuma concorrência" (direct awards and consultas prévias), each by contracts and by value, over
 * all the years the entity's figures cover too. With the procedures' explanations for the glossary.
 */
type National = NationalShares & { limited: NationalShares; plain: Record<string, string> };

/**
 * A private individual has no page, not even by typing the NIF: their contracts still show in the lists. An API too
 * busy to answer (503, or down) is "busy": the page says to come back in a moment instead of failing.
 */
const loadParty = cache(async (nif: string): Promise<ContractPartyDetail | null | "busy"> => {
  if (!isNif(nif)) return null;
  try {
    const party = await getContractParty(nif);
    return party.person ? null : party;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    if (error instanceof ApiError && (error.status === null || error.status >= 500)) return "busy";
    throw error;
  }
});

/** Which side the page shows: on both sides, the one asked for (?lado=), else the side with more value. */
function shownSide(party: ContractPartyDetail, lado: string | string[] | undefined): { shown: SideKey; both: boolean; asked: boolean } {
  const buyer = party.asEntity.count > 0;
  const supplier = party.asSupplier.count > 0;
  const both = buyer && supplier;
  const asked = lado === "comprador" || lado === "fornecedor" ? lado : null;
  const preferred: SideKey = party.asSupplier.total > party.asEntity.total ? "fornecedor" : "comprador";
  const shown: SideKey = both ? (asked ?? preferred) : buyer ? "comprador" : "fornecedor";
  return { shown, both, asked: both && asked !== null && asked !== preferred };
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const party = await loadParty((await params).nif);
  if (!party) return { title: "Entidade não encontrada" };
  if (party === "busy") return { title: "Contratos públicos", robots: { index: false } };
  const { shown, both, asked } = shownSide(party, (await searchParams).lado);
  const view = SIDES[shown];
  const side = shown === "comprador" ? party.asEntity : party.asSupplier;
  return {
    title: `${party.name}: contratos públicos${both ? ` ${view.title.toLowerCase()}` : ""}`,
    description: `${party.name} no Portal BASE: ${contractsLabel(side.count)} ${view.meta} (${formatEurosDetail(side.total)}), ajustes diretos e ${view.counterpartTitle.toLowerCase()}.`,
    // The side shown by default has the bare address; the other one is a page of its own.
    alternates: { canonical: `/contratos/entidade/${party.nif}${asked ? `?lado=${shown}` : ""}` },
  };
}

/** "29,4% do valor · 65,9% dos contratos". */
const shares = (count: number, total: number, side: { count: number; total: number }) =>
  `${formatPercent(share(total, side.total))} do valor · ${formatPercent(share(count, side.count))} dos contratos`;

function Side({ shown, side, national }: { shown: SideKey; side: ContractSide; national: National | null }) {
  const view = SIDES[shown];
  const years = sideYears(side);
  const limited = side.byProcedure.length > 0 ? byCompetition(side.byProcedure).limited : null;
  const explainDirect = national?.plain.direct_award;
  const categories = cpvCategories(side.byCpv).map((item) => ({ ...item, key: item.label }));
  const charts = side.count >= FEW && (categories.length > 0 || side.byProcedure.length > 0 || side.byYear.length > 1);
  return (
    <section className="rounded-2xl border border-line p-5">
      <h2 className="text-xl font-bold">{view.title}</h2>
      <section aria-labelledby="em-resumo" className="mt-4">
        <h3 id="em-resumo" className="font-mono text-xs uppercase tracking-widest text-muted">
          Em resumo
        </h3>
        <p className="mt-1 max-w-2xl leading-relaxed">{partySummary(side, shown, national).join(" ")}</p>
      </section>
      {/* Spaces between a figure's parts, so its text reads "Contratos 1 089 2012–2026", not glued. */}
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <dt className="font-mono text-xs text-muted">Contratos</dt>{" "}
          <dd className="text-2xl font-bold tabular-nums">{formatNumber(side.count)}</dd>{" "}
          {years && (
            <dd className="font-mono text-xs text-muted">{years.first === years.last ? years.first : `${years.first}–${years.last}`}</dd>
          )}{" "}
        </div>
        <div>
          <dt className="font-mono text-xs text-muted">
            <Term term="valor contratado" explain={VALOR_CONTRATADO}>
              Valor contratado
            </Term>
          </dt>{" "}
          <dd className="text-2xl font-bold tabular-nums">{formatEurosDetail(side.total)}</dd>{" "}
        </div>
        <div className="col-span-2 sm:col-span-1">
          <dt className="font-mono text-xs text-muted">
            {explainDirect ? (
              <Term term="um ajuste direto" explain={explainDirect}>
                Por ajuste direto
              </Term>
            ) : (
              "Por ajuste direto"
            )}
          </dt>{" "}
          <dd className="text-2xl font-bold tabular-nums">{formatNumber(side.directAwards)}</dd>{" "}
          <dd className="font-mono text-xs text-muted">
            {percentOf(side.directAwards, side.count)} dos contratos
            {side.directAwardTotal !== null &&
              ` · ${formatEurosDetail(side.directAwardTotal)} (${percentOf(side.directAwardTotal, side.total) ?? "0,0%"} do valor)`}
          </dd>{" "}
          {/* The card counts both kinds; "Como ganhou" lists them apart. */}
          {side.byProcedure.some((item) => item.kind === "direct_award_simplified") && (
            <dd className="font-mono text-xs text-muted">Inclui ajuste direto simplificado.</dd>
          )}{" "}
          {national && (
            <dd className="mt-1 font-mono text-xs text-muted">
              Média nacional de ajustes diretos: {percentOf(national.countShare, 100)} dos contratos · {percentOf(national.totalShare, 100)}{" "}
              do valor
            </dd>
          )}{" "}
        </div>
      </dl>
      {/* The overview's wider group, the same procedures on both sides. */}
      {limited && side.count > 0 && (
        <p className="mt-3 text-sm">
          <span className="font-bold">Pouca ou nenhuma concorrência</span> (ajuste direto, simplificado ou consulta prévia):{" "}
          {shares(limited.count, limited.total, side)}.{" "}
          {national && (
            <span className="block font-mono text-xs text-muted">
              Média nacional: {formatPercent(national.limited.totalShare)} do valor · {formatPercent(national.limited.countShare)} dos
              contratos
            </span>
          )}
        </p>
      )}
      {side.consortium && side.consortium.count > 0 && (
        <p className="mt-3 text-sm text-muted">
          Inclui {contractsLabel(side.consortium.count)}{" "}
          <Term term="um contrato em consórcio" explain={CONSORCIO}>
            em consórcio
          </Term>{" "}
          ({formatEurosDetail(side.consortium.total)}).
        </p>
      )}
      {charts && (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {categories.length > 0 && <ShareChart id="o-que" title={view.what} items={categories} note={mostValue(categories)} />}
          {side.byProcedure.length > 0 && (
            <ShareChart
              id="como"
              title={view.how}
              items={side.byProcedure.map((item) => ({ ...item, key: item.kind }))}
              explain={national?.plain}
            />
          )}
          {/* One year alone is no trend. */}
          {side.byYear.length > 1 && (
            <div className="md:col-span-2">
              <YearChart id="ao-longo" years={side.byYear} />
            </div>
          )}
        </div>
      )}
      {side.counterparts.length > 0 && (
        <div className="mt-5">
          <Ranking
            title={view.counterpartTitle}
            items={side.counterparts}
            href={(key) => (isNif(key) ? `/contratos/entidade/${key}` : null)}
            whole={side.total}
            shareLabel={view.shareLabel}
            format={formatEurosDetail}
          />
        </div>
      )}
    </section>
  );
}

export default async function ContractPartyPage({ params, searchParams }: Props) {
  await connection();
  // The update date is the one the overview shows: the same call, already kept by the API.
  const [party, updated, national, { lado }] = await Promise.all([
    params.then(({ nif }) => loadParty(nif)),
    getContractStats("year").catch(() => null),
    getProcedureTotals()
      .then((procedures): National | null => {
        const direct = directAwardTotals(procedures);
        if (direct.allCount === 0) return null;
        const limited = byCompetition(procedures).limited;
        const plain = Object.fromEntries(procedures.flatMap((item) => (item.plain ? [[item.kind, item.plain]] : [])));
        return {
          countShare: direct.countShare,
          totalShare: direct.totalShare,
          limited: { countShare: share(limited.count, direct.allCount), totalShare: share(limited.total, direct.allTotal) },
          plain,
        };
      })
      .catch(() => null),
    searchParams,
  ]);
  if (!party) notFound();
  if (party === "busy") return <Busy />;
  const { shown, both } = shownSide(party, lado);
  const role = both ? "Entidade pública e fornecedor" : shown === "comprador" ? "Entidade pública" : "Fornecedor do Estado";
  const view = SIDES[shown];
  const side = shown === "comprador" ? party.asEntity : party.asSupplier;
  // With tabs, the latest contracts of the side shown.
  const latest = both
    ? party.latest.filter((contract) =>
        (shown === "comprador" ? contract.entities : contract.suppliers).some((other) => other.nif === party.nif),
      )
    : party.latest;

  return (
    <div data-wide className="pb-4">
      <BreadcrumbLd
        items={[
          { name: "Contratos públicos", path: "/contratos" },
          { name: party.name, path: `/contratos/entidade/${party.nif}` },
        ]}
      />
      <Link href="/contratos" className="mb-6 inline-block font-mono text-sm text-muted hover:text-ink hover:underline">
        ← Contratos públicos
      </Link>
      <header className="mb-8">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-muted">{role}</p>
        <h1 className="break-words text-3xl font-bold leading-tight sm:text-4xl">{party.name}</h1>
        <p className="mt-2 font-mono text-sm text-muted">NIF {party.nif}</p>
        {/* Shown for reading; the name exactly as BASE publishes it, for anyone looking it up there. */}
        {party.rawName !== party.name && <p className="mt-1 font-mono text-xs text-muted">Nome no BASE: {party.rawName}</p>}
      </header>

      {both && (
        <nav aria-label="Como comprador ou fornecedor" className="mb-4 flex flex-wrap gap-2">
          {(Object.keys(SIDES) as SideKey[]).map((key) => (
            <Link
              key={key}
              href={`/contratos/entidade/${party.nif}?lado=${key}`}
              aria-current={key === shown ? "page" : undefined}
              className={`rounded-full border px-4 py-2 font-mono text-sm font-bold ${
                key === shown ? "border-ink bg-ink text-paper" : "border-line hover:bg-surface"
              }`}
            >
              {SIDES[key].title}
            </Link>
          ))}
        </nav>
      )}
      <Side shown={shown} side={side} national={national} />

      {/* The API's latest contracts mix both sides (up to 10): a tab may have none of them, but always has its full list. */}
      <section aria-labelledby="ultimos" className="mt-10">
        <h2 id="ultimos" className="text-2xl font-bold">
          Últimos contratos
        </h2>
        {latest.length > 0 && (
          <div className="mt-4">
            <ContractList contracts={latest} label="Últimos contratos" />
          </div>
        )}
        <p className="mt-4 font-mono text-sm">
          <Link href={`/contratos?tipo=todos&${view.filter}=${party.nif}#lista`} className="text-link underline">
            Ver todos os contratos {view.all}
          </Link>
        </p>
      </section>

      <p className="mt-8 max-w-2xl text-sm leading-relaxed text-muted">
        Os números mostram o que as entidades públicas publicaram no Portal BASE. Valor contratado:{" "}
        {VALOR_CONTRATADO.charAt(0).toLowerCase()}
        {VALOR_CONTRATADO.slice(1)} Em consórcio: {CONSORCIO.charAt(0).toLowerCase()}
        {CONSORCIO.slice(1)} Um ajuste direto é legal dentro dos limites da lei; os dados servem para conhecer padrões, não para tirar
        conclusões sobre um contrato em particular.
      </p>
      <ContractsSource updatedAt={updated?.updatedAt} source={updated?.source} />
    </div>
  );
}

function Busy() {
  return (
    <div data-wide>
      <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Contratos públicos</h1>
      <p className="mt-6 rounded-2xl border border-dashed border-line p-8 text-center text-muted">
        Os contratos estão com muita procura neste momento. Tenta daqui a pouco.
      </p>
    </div>
  );
}
