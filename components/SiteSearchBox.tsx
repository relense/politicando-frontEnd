import Form from "next/form";

/** «Procurar no Politicando» on /procurar: one search across the site. Everywhere else, the header's palette. */
export function SiteSearchBox({ defaultValue = "", autoFocus = false }: { defaultValue?: string; autoFocus?: boolean }) {
  return (
    <Form action="/procurar" role="search" aria-label="Procurar no Politicando" className="flex gap-2">
      <label className="min-w-0 flex-1">
        <span className="sr-only">Procurar no Politicando</span>
        <input
          type="search"
          name="q"
          defaultValue={defaultValue}
          maxLength={100}
          autoFocus={autoFocus}
          placeholder="Pessoas, sítios, partidos, leis, contratos…"
          className="h-10 w-full rounded-full border border-line bg-paper px-4 text-sm placeholder:text-muted focus:border-ink focus:outline-none"
        />
      </label>
      <button
        type="submit"
        aria-label="Procurar no Politicando"
        className="h-10 shrink-0 rounded-full border border-ink px-4 font-mono text-xs font-bold hover:bg-surface"
      >
        Procurar
      </button>
    </Form>
  );
}
