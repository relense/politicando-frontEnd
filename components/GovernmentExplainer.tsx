import { Term } from "@/components/Glossary";
import { HOW_A_GOVERNMENT_IS_BORN, TIERS } from "@/lib/governmentExplained";
import type { GovernmentMemberKind } from "@/lib/types";

const HEADING = "font-mono text-sm font-bold uppercase tracking-widest";

/** «Como nasce um governo»: the four steps, and how it falls. */
export function HowAGovernmentIsBorn() {
  return (
    <section aria-labelledby="como-nasce" className="mb-10">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="como-nasce" className={HEADING}>
          Como nasce um governo <span className="font-normal normal-case tracking-normal text-muted">· em 4 passos</span>
        </h2>
        <span className="font-mono text-xs text-[color:var(--stage-debate)]">1 minuto de leitura</span>
      </div>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {HOW_A_GOVERNMENT_IS_BORN.map((step, index) => (
          <li key={step.title} className="flex flex-col gap-2 rounded-2xl border border-line p-4">
            <span
              aria-hidden="true"
              className="flex size-7 items-center justify-center rounded-full bg-[var(--marker)] font-mono text-xs font-bold text-ink"
            >
              {index + 1}
            </span>
            <h3 className="font-bold leading-snug">
              <span className="sr-only">{index + 1}. </span>
              {step.title}
            </h3>
            <p className="text-sm leading-relaxed text-muted">{step.text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--stage-debate)_35%,transparent)] bg-[color-mix(in_srgb,var(--stage-debate)_7%,transparent)] p-4 text-sm leading-relaxed">
        <b>E como cai?</b> Se 116 dos 230 deputados aprovarem uma <Term id="moção de censura">moção de censura</Term>, o Governo é demitido.
        Por isso um Governo precisa de apoio no Parlamento para durar.
      </p>
    </section>
  );
}

/**
 * One tier of «quem é quem» (the Prime Minister, the ministers, the secretaries of State), shown where its people are:
 * what the tier does and «Pensa nisto como». The page's own links to the explained post sit by the person's card.
 */
export function TierNote({ kind, className = "" }: { kind: GovernmentMemberKind; className?: string }) {
  const tier = TIERS.find((item) => item.kind === kind)!;
  return (
    <div
      role="note"
      aria-label={`O que faz: ${tier.title}`}
      className={`grid gap-x-6 gap-y-2 rounded-xl border border-line bg-surface p-3 text-sm leading-relaxed sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] sm:p-4 ${className}`}
    >
      <p>
        <span className="mr-2 font-mono text-[11px] font-bold uppercase tracking-widest text-muted">{tier.title}</span>
        {tier.kind === "minister" ? (
          <>
            Cada um manda numa área: finanças, saúde, defesa… Juntos formam o <Term id="Conselho de Ministros">Conselho de Ministros</Term>,
            que aprova decretos e a proposta de Orçamento do Estado.
          </>
        ) : (
          tier.text
        )}
      </p>
      <p className="text-muted sm:border-l-2 sm:border-line sm:pl-4">
        <span className="mr-2 font-mono text-[11px] font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">
          Pensa nisto como
        </span>
        {tier.likeA}
      </p>
    </div>
  );
}
