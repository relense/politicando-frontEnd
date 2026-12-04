import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { ContractList, ContractsSource, percentOf, Ranking } from "@/components/ContractViews";
import { ApiError } from "@/lib/api/client";
import { contractsLabel, formatEurosShort, getContractParty, getContractStats, isNif, type ContractSide } from "@/lib/api/contracts";
import { formatNumber } from "@/lib/format";

type Props = { params: Promise<{ nif: string }>; searchParams: Promise<{ lado?: string | string[] }> };

/** Each side of a NIF in the contracts: what it's called, who is on the other side, and how the full list filters it. */
const SIDES = {
  comprador: { title: "Como comprador", counterpartTitle: "A quem mais pagou", all: "que adjudicou", filter: "entidade" },
  fornecedor: { title: "Como fornecedor", counterpartTitle: "Quem mais lhe pagou", all: "que ganhou", filter: "fornecedor" },
} as const;
type SideKey = keyof typeof SIDES;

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

function Side({ title, side, counterpartTitle }: { title: string; side: ContractSide; counterpartTitle: string }) {
  return (
    <section className="rounded-2xl border border-line p-5">
      <h2 className="text-xl font-bold">{title}</h2>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <div>
          <dt className="font-mono text-xs text-muted">Contratos</dt>
          <dd className="text-2xl font-bold tabular-nums">{formatNumber(side.count)}</dd>
        </div>
        <div>
          <dt className="font-mono text-xs text-muted">Valor contratado</dt>
          <dd className="text-2xl font-bold tabular-nums">{formatEurosShort(side.total)}</dd>
        </div>
        <div>
          <dt className="font-mono text-xs text-muted">Por ajuste direto</dt>
          <dd className="text-2xl font-bold tabular-nums">{formatNumber(side.directAwards)}</dd>
          <dd className="font-mono text-xs text-muted">{percentOf(side.directAwards, side.count)} dos contratos</dd>
        </div>
      </dl>
      {side.counterparts.length > 0 && (
        <div className="mt-5">
          <Ranking title={counterpartTitle} items={side.counterparts} href={(key) => (isNif(key) ? `/contratos/entidade/${key}` : null)} />
        </div>
      )}
    </section>
  );
}

export default async function ContractPartyPage({ params, searchParams }: Props) {
  await connection();
  // The update date is the one the overview shows: the same call, already kept by the API.
  const [party, updated, { lado }] = await Promise.all([
    params.then(({ nif }) => loadParty(nif)),
    getContractStats("year").catch(() => null),
    searchParams,
  ]);
  if (!party) notFound();
  const buyer = party.asEntity.count > 0;
  const supplier = party.asSupplier.count > 0;
  const both = buyer && supplier;
  const role = both ? "Entidade pública e fornecedor" : buyer ? "Entidade pública" : "Fornecedor do Estado";
  // On both sides, tabs: the one asked for (?lado=), else the side with more value.
  const asked = lado === "comprador" || lado === "fornecedor" ? lado : null;
  const shown: SideKey = both
    ? (asked ?? (party.asSupplier.total > party.asEntity.total ? "fornecedor" : "comprador"))
    : buyer
      ? "comprador"
      : "fornecedor";
  const view = SIDES[shown];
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
        <p className="mt-3 max-w-2xl leading-relaxed">
          {buyer && (
            <>
              Adjudicou <strong>{contractsLabel(party.asEntity.count)}</strong> públicos, no valor de{" "}
              <strong>{formatEurosShort(party.asEntity.total)}</strong> sem IVA.{" "}
            </>
          )}
          {supplier && (
            <>
              Ganhou <strong>{contractsLabel(party.asSupplier.count)}</strong> públicos, no valor de{" "}
              <strong>{formatEurosShort(party.asSupplier.total)}</strong> sem IVA.
            </>
          )}
        </p>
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
      <Side title={view.title} side={shown === "comprador" ? party.asEntity : party.asSupplier} counterpartTitle={view.counterpartTitle} />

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
        assinado, tal como as entidades o publicam: não são pagamentos confirmados. Um ajuste direto é legal dentro dos limites da lei; os
        dados servem para conhecer padrões, não para tirar conclusões sobre um contrato em particular.
      </p>
      <ContractsSource updatedAt={updated?.updatedAt} source={updated?.source} />
    </div>
  );
}
