import { Term } from "@/components/Glossary";
import Link from "next/link";
import { AsOf } from "@/components/AsOf";
import type { PartyAgreement, PartyVoteSummary as Summary } from "@/lib/api/partyVotes";
import { formatNumber, formatPercent, formatSlashDate } from "@/lib/format";
import { partyColor } from "@/lib/parliament";

/** What agreeing is made of, in the bar's order: joint abstentions count too, so they're shown apart (parties-api.md). */
const BOTH = [
  { key: "favor", label: "ambos a favor", opacity: 1 },
  { key: "against", label: "ambos contra", opacity: 0.6 },
  { key: "abstained", label: "ambos a abster-se", opacity: 0.3 },
] as const;

/** "900 ambos a favor, 120 ambos contra e 88 ambos a abster-se, em 1823 votações comparadas (de 10/06/2025 a 05/12/2026)". */
export function agreementDetail(item: PartyAgreement): string {
  const parts = item.both ? BOTH.map((kind) => `${formatNumber(item.both![kind.key])} ${kind.label}`) : [];
  const made = parts.length > 0 ? `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}, ` : "";
  const from = formatSlashDate(item.from);
  const to = formatSlashDate(item.to);
  return `${made}em ${formatNumber(item.compared)} votações comparadas${from && to ? ` (de ${from} a ${to})` : ""}`;
}

const share = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0);

/**
 * How the party voted in this legislature, at a glance: a bar of its positions, and the parties it votes with most
 * and least often. Beside the party's description, where the page would otherwise be empty.
 */
export function PartyVoteSummary({ acronym, summary, href }: { acronym: string; summary: Summary; href: string }) {
  const positions = [
    { key: "favor", label: "A favor", value: summary.favor, className: "bg-ink" },
    { key: "abstention", label: "Abstenção", value: summary.abstention, className: "bg-ink/45" },
    { key: "against", label: "Contra", value: summary.against, className: "bg-ink/15" },
  ];
  const counted = positions.reduce((sum, item) => sum + item.value, 0);
  const most = summary.agreement.slice(0, 3);
  // The two at the bottom, never one already among the top three.
  const least = summary.agreement.slice(Math.max(3, summary.agreement.length - 2)).reverse();

  return (
    <section aria-labelledby="como-vota" className="mt-8 rounded-2xl border border-line p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="como-vota" className="font-mono text-sm font-bold uppercase tracking-widest">
          Como vota no Parlamento
        </h2>
        <span className="font-mono text-xs text-muted">
          {new Intl.NumberFormat("pt-PT", { useGrouping: "always" }).format(summary.total)} votações
          {summary.legislature && (
            <>
              {" "}
              · {summary.legislature} <Term id="legislatura">Legislatura</Term>
            </>
          )}
        </span>
      </div>

      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-surface" aria-hidden="true">
        {positions.map((item) => (
          <span key={item.key} className={item.className} style={{ width: `${share(item.value, counted)}%` }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs">
        {positions.map((item) => (
          <li key={item.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2.5 rounded-sm ${item.className}`} />
            {item.key === "abstention" ? <Term id="abstenção">{item.label}</Term> : item.label}{" "}
            <span className="font-bold">{formatPercent(share(item.value, counted))}</span>
          </li>
        ))}
      </ul>

      {most.length > 0 && (
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Alignment title={`Vota mais vezes com`} items={most} />
          {least.length > 0 && <Alignment title="E menos vezes com" items={least} />}
        </div>
      )}
      {most.length > 0 && summary.agreement.some((item) => item.both) && (
        <ul aria-hidden="true" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted">
          {BOTH.map((kind) => (
            <li key={kind.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-ink" style={{ opacity: kind.opacity }} />
              {kind.label}
            </li>
          ))}
        </ul>
      )}
      {most.length > 0 && summary.definition && <p className="mt-3 text-xs leading-relaxed text-muted">{summary.definition}</p>}

      <p className="mt-4 flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted">
        <span>
          Sem contar votações por unanimidade. Os votos são registados por <Term id="grupo parlamentar">grupo parlamentar</Term>.
        </span>
        <Link href={href} className="font-mono font-bold text-link underline">
          Ver as votações do {acronym} →
        </Link>
      </p>
      <AsOf value={summary.asOf} className="mt-2" />
    </section>
  );
}

function Alignment({ title, items }: { title: string; items: Summary["agreement"] }) {
  return (
    <div>
      <h3 className="mb-2 font-mono text-xs text-muted">{title}</h3>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li
            key={item.slug}
            title={agreementDetail(item)}
            className="grid grid-cols-[3.5rem_minmax(0,1fr)_3rem] items-center gap-2 font-mono text-xs"
          >
            <span className="font-bold">{item.acronym}</span>
            <span className="flex h-2 overflow-hidden rounded-full bg-surface" aria-hidden="true">
              {item.both && item.compared > 0 ? (
                // The three kinds of agreeing, each its share of the votes compared: together they make the percentage.
                BOTH.map((kind) => (
                  <span
                    key={kind.key}
                    className="block h-full"
                    style={{
                      width: `${(item.both![kind.key] / item.compared) * 100}%`,
                      backgroundColor: partyColor(item.slug),
                      opacity: kind.opacity,
                    }}
                  />
                ))
              ) : (
                <span className="block h-full rounded-full" style={{ width: `${item.pct}%`, backgroundColor: partyColor(item.slug) }} />
              )}
            </span>
            <span className="text-right">{formatPercent(item.pct)}</span>
            <span className="sr-only">: {agreementDetail(item)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
