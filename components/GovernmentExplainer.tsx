import Link from "next/link";
import { Term } from "@/components/Glossary";
import { HOW_A_GOVERNMENT_IS_BORN, ROLE_PATHS, TIERS } from "@/lib/governmentExplained";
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

/** «Quem é quem»: the Prime Minister, the ministers and the secretaries of State, what each does, with how many there are. */
export function WhoIsWho({ counts }: { counts: Record<GovernmentMemberKind, number> }) {
  return (
    <section aria-labelledby="quem-e-quem" className="mb-10">
      <h2 id="quem-e-quem" className={HEADING}>
        Quem é quem <span className="font-normal normal-case tracking-normal text-muted">· três degraus</span>
      </h2>
      <p className="mt-1 text-sm text-muted">Pensa no Governo como uma grande organização. Cada degrau tem um papel diferente.</p>
      <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {TIERS.map((tier) => {
          const count = counts[tier.kind];
          const path = ROLE_PATHS[tier.kind];
          return (
            <li key={tier.kind} className="grid gap-4 p-4 sm:grid-cols-[5rem_minmax(0,1fr)_minmax(0,0.8fr)] sm:p-5">
              <p className="flex items-baseline gap-2 sm:flex-col sm:gap-0">
                <span className="text-3xl font-bold leading-none tabular-nums">{count}</span>
                <span className="font-mono text-[11px] text-muted">{count === 1 ? tier.unit[0] : tier.unit[1]}</span>
              </p>
              <div>
                <h3 className="text-lg font-bold leading-snug">{tier.title}</h3>
                <p className="mt-1 text-sm leading-relaxed">
                  {tier.kind === "minister" ? (
                    <>
                      Cada um manda numa área: finanças, saúde, defesa… Juntos formam o{" "}
                      <Term id="Conselho de Ministros">Conselho de Ministros</Term>, que aprova decretos e a proposta de Orçamento do
                      Estado.
                    </>
                  ) : (
                    tier.text
                  )}
                </p>
                {path && (
                  <Link href={path} className="mt-2 inline-block font-mono text-xs font-bold text-link underline">
                    O cargo explicado →
                  </Link>
                )}
              </div>
              <p className="border-l-2 border-line pl-4 text-sm text-muted">
                <span className="mb-1 block font-mono text-[11px] font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">
                  Pensa nisto como
                </span>
                {tier.likeA}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
