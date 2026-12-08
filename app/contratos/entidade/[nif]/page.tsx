import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { ContractList, ContractsSource, percentOf, Ranking, ShareChart, YearChart } from "@/components/ContractViews";
import { ApiError } from "@/lib/api/client";
import {
  contractsLabel,
  directAwardTotals,
  formatEurosShort,
  getContractParty,
  getContractStats,
  getProcedureTotals,
  isNif,
  partySummary,
  type ContractSide,
} from "@/lib/api/contracts";
import { cpvCategories, mostValue } from "@/lib/cpvCategories";
import { formatNumber } from "@/lib/format";

type Props = { params: Promise<{ nif: string }>; searchParams: Promise<{ lado?: string | string[] }> };

/** Each side of a NIF in the contracts: what it's called, who is on the other side, and how the full list filters it. */
const SIDES = {
  comprador: {
    title: "Como comprador",
    counterpartTitle: "Principais fornecedores",
    all: "que adjudicou",
    filter: "entidade",
    what: "O que comprou",
    how: "Como contratou",
  },
  fornecedor: {
    title: "Como fornecedor",
    counterpartTitle: "Principais clientes",
    all: "que ganhou",
    filter: "fornecedor",
    what: "O que vendeu",
    how: "Como ganhou",
  },
} as const;
type SideKey = keyof typeof SIDES;

/** Below this many contracts, shares and charts say little: the summary and the list only. */
const FEW = 5;

/** The national share of direct awards, from the overview's own totals: the benchmark beside an entity's. */
type National = { countShare: number; totalShare: number };

const loadParty = cache(async (nif: string) => {
  if (!isNif(nif)) return null;
  try {
    return await getContractParty(nif);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const party = await loadParty((await params).nif);
  if (!party) return { title: "Entidade não encontrada" };
  const parts = [
    party.asEntity.count > 0 && `${contractsLabel(party.asEntity.count)} adjudicados (${formatEurosShort(party.asEntity.total)})`,
    party.asSupplier.count > 0 && `${contractsLabel(party.asSupplier.count)} ganhos (${formatEurosShort(party.asSupplier.total)})`,
  ].filter(Boolean);
  // A buyer's partners are its suppliers; a supplier's are its clients.
  const partners =
    party.asEntity.count > 0 && party.asSupplier.count > 0
      ? "principais fornecedores e clientes"
      : party.asEntity.count > 0
        ? "principais fornecedores"
        : "principais clientes";
  return {
    title: `${party.name}: contratos públicos`,
    description: `${party.name} no Portal BASE: ${parts.join(" e ")}, ajustes diretos e ${partners}.`,
    alternates: { canonical: `/contratos/entidade/${party.nif}` },
  };
}

function Side({ shown, side, national }: { shown: SideKey; side: ContractSide; national: National | null }) {
  const view = SIDES[shown];
  const categories = cpvCategories(side.byCpv).map((item) => ({ ...item, key: item.label }));
  const charts = side.count >= FEW && (categories.length > 0 || side.byProcedure.length > 0 || side.byYear.length > 1);
  return (
    <section className="rounded-2xl border border-line p-5">
      <h2 className="text-xl font-bold">{view.title}</h2>
      <section aria-labelledby="em-resumo" className="mt-4">
        <h3 id="em-resumo" className="font-mono text-xs uppercase tracking-widest text-muted">
          Em resumo
        </h3>
        <p className="mt-1 max-w-2xl leading-relaxed">{partySummary(side, shown, national?.countShare).join(" ")}</p>
      </section>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <dt className="font-mono text-xs text-muted">Contratos</dt>
          <dd className="text-2xl font-bold tabular-nums">{formatNumber(side.count)}</dd>
        </div>
        <div>
          <dt className="font-mono text-xs text-muted">Valor contratado</dt>
          <dd className="text-2xl font-bold tabular-nums">{formatEurosShort(side.total)}</dd>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <dt className="font-mono text-xs text-muted">Por ajuste direto</dt>
          <dd className="text-2xl font-bold tabular-nums">{formatNumber(side.directAwards)}</dd>
          <dd className="font-mono text-xs text-muted">
            {percentOf(side.directAwards, side.count)} dos contratos
            {side.directAwardTotal !== null &&
              ` · ${formatEurosShort(side.directAwardTotal)} (${percentOf(side.directAwardTotal, side.total) ?? "0,0%"} do valor)`}
          </dd>
          {national && (
            <dd className="mt-1 font-mono text-xs text-muted">
              Média nacional: {percentOf(national.countShare, 100)} dos contratos · {percentOf(national.totalShare, 100)} do valor
            </dd>
          )}
        </div>
      </dl>
      {side.consortium && side.consortium.count > 0 && (
        <p className="mt-3 text-sm text-muted">
          Inclui {contractsLabel(side.consortium.count)} em consórcio ({formatEurosShort(side.consortium.total)}).
        </p>
      )}
      {charts && (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {categories.length > 0 && <ShareChart id="o-que" title={view.what} items={categories} note={mostValue(categories)} />}
          {side.byProcedure.length > 0 && (
            <ShareChart id="como" title={view.how} items={side.byProcedure.map((item) => ({ ...item, key: item.kind }))} />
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
        return direct.allCount > 0 ? { countShare: direct.countShare, totalShare: direct.totalShare } : null;
      })
      .catch(() => null),
    searchParams,
  ]);
  if (!party) notFound();
  const buyer = party.asEntity.count > 0;
  const supplier = party.asSupplier.count > 0;
  // A private individual: the list only, no summary, figures or comparisons.
  const person = party.person;
  const both = buyer && supplier && !person;
  const role = both ? "Entidade pública e fornecedor" : buyer ? "Entidade pública" : "Fornecedor do Estado";
  // On both sides, tabs: the one asked for (?lado=), else the side with more value.
  const asked = lado === "comprador" || lado === "fornecedor" ? lado : null;
  const shown: SideKey = both
    ? (asked ?? (party.asSupplier.total > party.asEntity.total ? "fornecedor" : "comprador"))
    : buyer
      ? "comprador"
      : "fornecedor";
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
      <Link href="/contratos" className="mb-6 inline-block font-mono text-sm text-muted hover:text-ink hover:underline">
        ← Contratos públicos
      </Link>
      <header className="mb-8">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-muted">{role}</p>
        <h1 className="break-words text-3xl font-bold leading-tight sm:text-4xl">{party.name}</h1>
        <p className="mt-2 font-mono text-sm text-muted">NIF {party.nif}</p>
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
      {!person && <Side shown={shown} side={side} national={national} />}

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
        Os números mostram o que as entidades públicas publicaram no Portal BASE. O valor contratado é o preço com que cada contrato foi
        assinado, tal como as entidades o publicam: não são pagamentos confirmados. Num contrato em consórcio, com mais de um fornecedor,
        cada fornecedor conta com o valor total do contrato. Um ajuste direto é legal dentro dos limites da lei; os dados servem para
        conhecer padrões, não para tirar conclusões sobre um contrato em particular.
      </p>
      <ContractsSource updatedAt={updated?.updatedAt} source={updated?.source} />
    </div>
  );
}
