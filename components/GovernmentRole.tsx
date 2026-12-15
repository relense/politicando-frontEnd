import { titleNoteHeading } from "@/lib/governmentExplained";
import type { ExplanationSource, GovernmentRole } from "@/lib/types";

/**
 * Where an explanation comes from, and that AI wrote it when it did, naming the source itself: the organic law for a
 * minister, the delegation order (despacho) for a secretary of state. «Texto gerado por IA a partir do Despacho n.º …».
 */
export function ExplanationNote({ source, aiGenerated }: { source: ExplanationSource | null; aiGenerated: boolean }) {
  if (!source && !aiGenerated) return null;
  return (
    <p className="font-mono text-[11px] leading-relaxed text-muted">
      {aiGenerated ? (source ? "Texto gerado por IA a partir do " : "Texto gerado por IA.") : source ? "Fonte: " : null}
      {source &&
        (source.url ? (
          <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-ink">
            {source.label}
            <span className="sr-only"> (abre num novo separador)</span>
          </a>
        ) : (
          source.label
        ))}
      {source && "."}
    </p>
  );
}

/** «Numa frase»: the post in one sentence. */
export function OneLiner({ text, label = "Numa frase" }: { text: string; label?: string }) {
  return (
    <div className="rounded-xl border border-[color-mix(in_srgb,var(--stage-debate)_35%,transparent)] bg-[color-mix(in_srgb,var(--stage-debate)_7%,transparent)] p-4">
      <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">{label}</p>
      <p className="mt-1 leading-relaxed">{text}</p>
    </div>
  );
}

/** What the post does day to day: cards on a page, a list in the narrow panel. */
export function Duties({ duties, layout }: { duties: GovernmentRole["duties"]; layout: "cards" | "list" }) {
  if (duties.length === 0) return null;
  if (layout === "list")
    return (
      <ul className="grid gap-2.5">
        {duties.map((duty) => (
          <li key={duty.title} className="flex gap-2.5 text-sm leading-relaxed">
            <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--stage-approved)]" />
            <span>
              <b>{duty.title}.</b> {duty.text}
            </span>
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {duties.map((duty) => (
        <li key={duty.title} className="rounded-2xl border border-line p-4">
          <h3 className="font-bold leading-snug">{duty.title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">{duty.text}</p>
        </li>
      ))}
    </ul>
  );
}

/** «Porquê «de Estado»?»: what a word in the title means, from the law. */
export function TitleNote({ title, note }: { title: string; note: string }) {
  return (
    <p className="text-sm leading-relaxed">
      <b>{titleNoteHeading(title)}</b> <span className="text-muted">{note}</span>
    </p>
  );
}
