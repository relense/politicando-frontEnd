import Link from "next/link";
import type { ContractGroup, ContractParty, ContractSummary } from "@/lib/api/contracts";
import { competitionOf, contractsLabel, formatEuros, formatEurosDetail, formatEurosShort, share } from "@/lib/api/contracts";
import { Term } from "@/components/Glossary";
import { formatDate, formatPercent } from "@/lib/format";

/** A body or company, linked to its page when BASE published its NIF. */
export function PartyName({ party }: { party: ContractParty }) {
  return party.nif ? (
    <Link href={`/contratos/entidade/${party.nif}`} className="text-link underline-offset-2 hover:underline">
      {party.name}
    </Link>
  ) : (
    <span>{party.name}</span>
  );
}

/** Between parts of a row that sit apart on screen, so a screen reader or a copy reads "278 contratos · 134 milhões €". */
export const Sep = () => <span className="sr-only"> · </span>;

/** A part of a whole in whole percents, "<1%" for a sliver: "17%". */
export function wholePercent(part: number, whole: number): string | null {
  if (whole <= 0) return null;
  const value = (part / whole) * 100;
  return part > 0 && value < 1 ? "<1%" : `${Math.round(value)}%`;
}

/** The colour of each kind of procedure, the same in the bars, the table and the badges. */
export const COMPETITION_COLOR = {
  open: "var(--stage-law)",
  limited: "var(--stage-stopped)",
  other: "var(--stage-submitted)",
} as const;

export function ProcedureBadge({ kind, label }: { kind: string; label: string }) {
  const color = COMPETITION_COLOR[competitionOf(kind)];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold"
      style={{ color, backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)` }}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}

/** A contract with more than one supplier, in a list or on its own page. */
export const ConsortiumBadge = () => (
  <span className="rounded-full border border-line px-2 py-0.5 font-mono text-[11px] font-bold">Em consórcio</span>
);

const names = (parties: ContractParty[]) =>
  parties.map((party, index) => (
    <span key={`${party.nif}-${index}`}>
      {index > 0 && ", "}
      <PartyName party={party} />
    </span>
  ));

/** One contract in a list: what was bought, by whom and from whom on the left; the price and the source on the right. */
export function ContractItem({ contract }: { contract: ContractSummary }) {
  return (
    <li className="grid gap-4 rounded-2xl border border-line p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <ProcedureBadge kind={contract.procedure.kind} label={contract.procedure.label} />
          {/* More than one supplier: each counts the contract's full price, so the badge says why. */}
          {contract.suppliers.length > 1 && (
            <>
              <Sep />
              <ConsortiumBadge />
            </>
          )}
          <Sep />
          <span className="font-mono text-xs text-muted">{formatDate(contract.publishedAt ?? contract.signedAt)}</span>
        </div>
        <h3 className="mt-2 line-clamp-4 break-words font-bold leading-snug">
          <Link href={`/contratos/${contract.id}`} className="hover:underline">
            {contract.object}
          </Link>
        </h3>
        <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-3">
          {contract.entities.length > 0 && (
            <>
              <dt className="font-mono text-[11px] uppercase tracking-wider text-muted sm:pt-0.5">Quem contratou</dt>
              <dd className="min-w-0 break-words">{names(contract.entities)}</dd>
            </>
          )}
          <dt className="font-mono text-[11px] uppercase tracking-wider text-muted sm:pt-0.5">Adjudicado a</dt>
          <dd className="min-w-0 break-words">{contract.suppliers.length === 0 ? "Não publicado" : names(contract.suppliers)}</dd>
        </dl>
      </div>
      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-start">
        <p className="text-right">
          <span className="block text-xl font-bold tabular-nums">
            {contract.price === null ? "Preço não publicado" : formatEuros(contract.price)}
          </span>{" "}
          {contract.price !== null && <span className="block font-mono text-[11px] text-muted">sem IVA</span>}
        </p>
        {contract.baseUrl && (
          <a
            href={contract.baseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-lg border border-line px-2.5 py-1 font-mono text-[11px] font-bold hover:bg-surface"
          >
            Ver no BASE <span aria-hidden="true">↗</span>
            <span className="sr-only"> (abre noutra janela)</span>
          </a>
        )}
      </div>
    </li>
  );
}

export function ContractList({ contracts, label }: { contracts: ContractSummary[]; label: string }) {
  return (
    <ul aria-label={label} className="space-y-3">
      {contracts.map((contract) => (
        <ContractItem key={contract.id} contract={contract} />
      ))}
    </ul>
  );
}

/**
 * How a whole splits, by value: a bar for each part's share of the total, the percentage and euros in words beside it
 * and the number of contracts under it, so the colour of the bar is never the only way to read it.
 */
export function ShareChart({
  id,
  title,
  items,
  note,
  explain,
}: {
  id: string;
  title: string;
  items: { key: string; label: string; count: number; total: number }[];
  note?: string | null;
  /** A glossary text by item key: a "?" beside that item. */
  explain?: Record<string, string>;
}) {
  const all = items.reduce((sum, item) => sum + item.total, 0);
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-line p-4">
      <h3 id={id} className="font-bold">
        {title}
      </h3>
      {note && <p className="mt-1 text-sm leading-relaxed">{note}</p>}
      <ul className="mt-3 space-y-3">
        {items.map((item) => (
          <li key={item.key} className="text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words">
                {explain?.[item.key] ? (
                  <Term term={item.label.toLowerCase()} explain={explain[item.key]!}>
                    {item.label}
                  </Term>
                ) : (
                  item.label
                )}
              </span>
              <Sep />
              <span className="shrink-0 font-mono text-xs tabular-nums">
                <strong>{percentOf(item.total, all) ?? "0,0%"}</strong> · {formatEurosDetail(item.total)}
              </span>
            </div>
            <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-surface">
              <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(1, share(item.total, all))}%` }} />
            </div>
            <Sep />
            <p className="mt-0.5 font-mono text-[11px] text-muted">{contractsLabel(item.count)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The stripes the overview's "Por ano" gives the year still running. */
const RUNNING_YEAR = {
  backgroundImage:
    "repeating-linear-gradient(135deg, color-mix(in srgb, var(--stage-submitted) 55%, transparent) 0 7px, color-mix(in srgb, var(--stage-submitted) 18%, transparent) 7px 14px)",
  border: "1px dashed var(--stage-submitted)",
} as const;

/**
 * Contracted value year by year, oldest first: one bar per year, relative to the biggest, the value and the number of
 * contracts in words. Rows rather than columns, so 15 years still fit a phone. The year still running is striped and
 * says "até agora", as on the overview.
 */
export function YearChart({ id, years }: { id: string; years: { year: number; count: number; total: number }[] }) {
  const max = Math.max(0, ...years.map((item) => item.total));
  const now = new Date().getFullYear();
  // Oldest first, whatever order the API sends.
  const sorted = [...years].sort((a, b) => a.year - b.year);
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-line p-4">
      <h3 id={id} className="font-bold">
        Ao longo do tempo
      </h3>
      <ul className="mt-3 space-y-2">
        {sorted.map((item) => {
          const current = item.year === now;
          return (
            <li key={item.year} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-3 text-sm">
              <span className="font-mono text-xs font-bold">{item.year}</span>
              <Sep />
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono text-[11px] text-muted">
                    {current && "até agora · "}
                    {contractsLabel(item.count)}
                  </span>
                  <Sep />
                  <span className="shrink-0 font-mono text-xs font-bold tabular-nums">{formatEurosDetail(item.total)}</span>
                </div>
                <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-surface">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(1, share(item.total, max))}%`,
                      ...(current ? RUNNING_YEAR : { backgroundColor: "var(--stage-submitted)" }),
                    }}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 font-mono text-[11px] text-muted">Pela data de celebração do contrato. O ano corrente ainda não acabou.</p>
    </section>
  );
}

/** A top-N list with a bar for each total, relative to the first. */
export function Ranking({
  title,
  items,
  href,
  note,
  whole,
  shareLabel = "do total",
  format = formatEurosShort,
}: {
  title: string;
  items: ContractGroup[];
  href?: (key: string) => string | null;
  note?: string;
  /** The entity's total for the side shown: each row then says its share of it ("17% do total"). */
  whole?: number;
  shareLabel?: string;
  format?: (value: number) => string;
}) {
  const max = items[0]?.total ?? 0;
  return (
    <section className="rounded-2xl border border-line p-4">
      <h3 className="font-bold">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Sem dados.</p>
      ) : (
        // The position from a CSS counter, so the page's text doesn't read "1. 1." on top of the list's own numbering.
        <ol className="mt-3 space-y-3 [counter-reset:rank]">
          {items.map((item, index) => {
            const link = href?.(item.key) ?? null;
            return (
              // By position: a private individual's row has no key of its own, and two of them stay two rows.
              <li key={index} className="text-sm [counter-increment:rank]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 break-words">
                    <span aria-hidden="true" className="mr-1 font-mono text-xs text-muted before:content-[counter(rank)_'.']" />
                    {link ? (
                      <Link href={link} className="text-link underline-offset-2 hover:underline">
                        {item.label}
                      </Link>
                    ) : (
                      item.label
                    )}
                  </span>
                  <Sep />
                  <span className="shrink-0 font-mono text-xs font-bold tabular-nums">{format(item.total)}</span>
                </div>
                <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-surface">
                  <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(1, share(item.total, max))}%` }} />
                </div>
                <Sep />
                <p className="mt-0.5 font-mono text-[11px] text-muted">
                  {contractsLabel(item.count)}
                  {whole !== undefined && whole > 0 && ` · ${wholePercent(item.total, whole)} ${shareLabel}`}
                </p>
              </li>
            );
          })}
        </ol>
      )}
      {note && <p className="mt-3 text-xs leading-relaxed text-muted">{note}</p>}
    </section>
  );
}

/** "Fonte: Portal BASE (IMPIC), através do dados.gov.pt", with when it was last imported. */
export function ContractsSource({ updatedAt, source }: { updatedAt?: string | null; source?: string | null }) {
  return (
    <p className="mt-10 border-t border-line pt-4 font-mono text-xs leading-relaxed text-muted">
      Fonte:{" "}
      {source ? (
        <a href={source} target="_blank" rel="noopener noreferrer" className="underline">
          Portal BASE (IMPIC), através do dados.gov.pt
        </a>
      ) : (
        "Portal BASE (IMPIC), através do dados.gov.pt"
      )}
      {updatedAt && ` · atualizado a ${formatDate(updatedAt.replace(" ", "T").replace(/\+00$/, "Z"))}`}. Valores sem IVA, tal como
      publicados pelas entidades públicas. Os textos dos contratos aparecem como foram publicados.
    </p>
  );
}

/** "12,3%" of something, or nothing for an empty whole. */
/** "14,5%", or "menos de 0,1%" for a sliver that would otherwise round to nothing. */
export const percentOf = (part: number, whole: number) => {
  if (whole <= 0) return null;
  const value = share(part, whole);
  return part > 0 && value < 0.05 ? "menos de 0,1%" : formatPercent(value);
};
