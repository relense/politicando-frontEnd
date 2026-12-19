import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Term } from "@/components/Glossary";
import { GovernmentPortrait } from "@/components/GovernmentPortrait";
import { calmly, getGovernment } from "@/lib/api/client";
import { formatLongDate } from "@/lib/format";
import { AI_FROM_CONSTITUTION, PRIME_MINISTER } from "@/lib/governmentExplained";
import { breadcrumbs, jsonLd, pageTitle } from "@/lib/seo";

const PATH = "/governo/cargos/primeiro-ministro";

export const metadata: Metadata = {
  title: pageTitle("O que faz o Primeiro-Ministro?"),
  description: PRIME_MINISTER.lead,
  alternates: { canonical: PATH },
};

const HEADING = "font-mono text-sm font-bold uppercase tracking-widest";

/** Words the glossary explains, underlined where they appear in the lists. */
function withTerms(text: string) {
  const parts = text.split(/(voto de confiança|moção de censura)/);
  return parts.map((part, index) =>
    part === "voto de confiança" ? (
      <Term key={index} id="moção de confiança">
        {part}
      </Term>
    ) : part === "moção de censura" ? (
      <Term key={index} id="moção de censura">
        {part}
      </Term>
    ) : (
      part
    ),
  );
}

/** The Prime Minister's post explained, for readers who know nothing about politics (the owner's design). */
export default async function PrimeMinisterExplained() {
  await connection();
  const government = await getGovernment().catch(calmly(null));
  const pm = government?.primeMinister ?? null;

  return (
    <article className="mx-auto max-w-4xl pb-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd([
            breadcrumbs([
              { name: "Governo", path: "/governo" },
              { name: "O que faz o Primeiro-Ministro?", path: PATH },
            ]),
          ]),
        }}
      />
      <nav aria-label="Caminho" className="mb-6 flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
        <Link href="/governo" className="hover:text-ink hover:underline">
          ← Governo
        </Link>
        <span aria-hidden="true">/</span>
        <span>Cargos explicados</span>
        <span aria-hidden="true">/</span>
        <span className="text-ink">Primeiro-Ministro</span>
      </nav>

      <header className="flex flex-wrap items-end gap-6">
        <div className="min-w-0 flex-[999_1_28rem]">
          <p className="inline-block rounded-full bg-[color-mix(in_srgb,var(--stage-debate)_12%,transparent)] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">
            O cargo explicado · 3 min
          </p>
          <h1 className="mt-3 text-4xl font-bold leading-tight sm:text-5xl">
            O que faz o{" "}
            <span className="bg-[linear-gradient(transparent_55%,var(--marker)_55%,var(--marker)_92%,transparent_92%)] px-1">
              Primeiro-Ministro
            </span>
            ?
          </h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted">{PRIME_MINISTER.lead}</p>
        </div>
        {pm && (
          <Link
            href={`/governo/${pm.id}`}
            className="flex min-w-0 flex-[1_1_16rem] items-center gap-3 rounded-2xl border border-line p-4 hover:bg-surface sm:max-w-xs"
          >
            <GovernmentPortrait name={pm.name} photoUrl={pm.photoUrl} size="sm" />
            <span className="min-w-0">
              <span className="block font-mono text-[10px] uppercase tracking-widest text-muted">Quem é agora</span>
              <span className="block font-bold">{pm.name}</span>
              {pm.startDate && <span className="block text-sm text-muted">desde {formatLongDate(pm.startDate)} →</span>}
            </span>
          </Link>
        )}
      </header>

      <section aria-labelledby="em-30-segundos" className="mt-12">
        <h2 id="em-30-segundos" className={HEADING}>
          Em 30 segundos
        </h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {PRIME_MINISTER.steps.map((step, index) => (
            <li key={step.title} className="rounded-2xl border border-line p-5">
              <span aria-hidden="true" className="text-3xl font-bold leading-none text-[color:var(--stage-submitted)]">
                {index + 1}
              </span>
              <h3 className="mt-2 text-lg font-bold">{step.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                {step.title === "Dirige o Governo" ? (
                  <>
                    Coordena os ministros e preside ao <Term id="Conselho de Ministros">Conselho de Ministros</Term>, onde se aprovam
                    decretos e a proposta de Orçamento.
                  </>
                ) : (
                  step.text
                )}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-label="Ideia comum e o que é na verdade"
        className="mt-10 grid overflow-hidden rounded-2xl border border-line sm:grid-cols-2"
      >
        <div className="bg-[color-mix(in_srgb,var(--contra)_8%,transparent)] p-6">
          <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-[color:var(--contra)]">Ideia comum</p>
          <p className="mt-2 text-2xl font-bold leading-snug">{PRIME_MINISTER.myth}</p>
        </div>
        <div className="bg-[color-mix(in_srgb,var(--favor)_8%,transparent)] p-6">
          <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-[color:var(--favor)]">Na verdade</p>
          <p className="mt-2 leading-relaxed">{PRIME_MINISTER.truth}</p>
        </div>
      </section>

      <section aria-labelledby="pode-nao-pode" className="mt-12">
        <h2 id="pode-nao-pode" className={`${HEADING} border-b-2 border-ink pb-2`}>
          O que pode e o que não pode
        </h2>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          <ul aria-label="Pode" className="grid content-start gap-3">
            {PRIME_MINISTER.can.map((item) => (
              <li key={item} className="flex gap-3 leading-relaxed">
                <span aria-hidden="true" className="font-bold text-[color:var(--favor)]">
                  ✓
                </span>
                <span>{withTerms(item)}</span>
              </li>
            ))}
          </ul>
          <ul aria-label="Não pode" className="grid content-start gap-3">
            {PRIME_MINISTER.cannot.map((item) => (
              <li key={item} className="flex gap-3 leading-relaxed">
                <span aria-hidden="true" className="font-bold text-[color:var(--contra)]">
                  ✕
                </span>
                <span>{withTerms(item)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="nao-confundir" className="mt-12">
        <h2 id="nao-confundir" className={HEADING}>
          Não confundir
        </h2>
        <p className="mt-1 text-sm text-muted">Três cargos com “Presidente” ou “Primeiro” no nome. Fazem coisas muito diferentes.</p>
        {/* Scrolls sideways on a phone: focusable, so the keyboard can scroll it too. */}
        <div
          tabIndex={0}
          role="region"
          aria-label="Comparação dos três cargos"
          className="mt-4 overflow-x-auto rounded-2xl border border-line"
        >
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <td className="p-4" />
                {PRIME_MINISTER.compare.posts.map((post, index) => (
                  <th key={post} scope="col" className={`p-4 font-bold ${index === 0 ? "bg-surface" : ""}`}>
                    {post}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {PRIME_MINISTER.compare.rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row" className="p-4 align-top font-mono text-[11px] font-bold uppercase tracking-widest text-muted">
                    {row.label}
                  </th>
                  {row.cells.map((cell, index) => (
                    <td key={cell} className={`p-4 align-top leading-relaxed ${index === 0 ? "bg-surface" : "text-muted"}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="mt-12 border-t border-line pt-4">
        <p className="max-w-xl font-mono text-xs leading-relaxed text-muted">
          {AI_FROM_CONSTITUTION} Fonte: {PRIME_MINISTER.source}.
        </p>
      </footer>
    </article>
  );
}
