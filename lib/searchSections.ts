/**
 * What the site's search and its palette share, safe for the browser: the sections in the order they're shown, the
 * shortest query, and how a copied number ("1843C", "PPL 398") is read.
 */

export type SearchHit = { title: string; meta: string | null; href: string };

/** An exact reference, the Budget and Parliament, then people, news and the rest. Never ordered by party. */
export const SEARCH_SECTIONS = [
  { key: "exato", label: "Número exato" },
  { key: "orcamento", label: "Orçamento do Estado" },
  { key: "iniciativas", label: "Iniciativas no Parlamento" },
  { key: "votacoes", label: "Votações" },
  { key: "pessoas", label: "Pessoas" },
  { key: "partidos", label: "Partidos" },
  { key: "noticias", label: "Notícias" },
  { key: "historias", label: "Histórias" },
  { key: "blog", label: "Blog" },
  { key: "podcast", label: "Podcast" },
  { key: "agenda", label: "Agenda" },
  { key: "contratos", label: "Contratos públicos" },
  { key: "sitios", label: "Sítios" },
  { key: "forum", label: "Fórum" },
] as const;

export type SearchSectionKey = (typeof SEARCH_SECTIONS)[number]["key"];

export const isSearchSection = (key: string): key is SearchSectionKey => SEARCH_SECTIONS.some((section) => section.key === key);

export const MIN_QUERY = 2;

/** The most one section gives when the palette's «Mostrar mais» asks for more (GET /api/procurar?limite=20). */
export const MORE_LIMIT = 20;

/** The query as searched: trimmed and at most 100 characters; null when it's too short to search. */
export function searchQuery(input: string): string | null {
  const q = input.trim().slice(0, 100);
  return q.length < MIN_QUERY ? null : q;
}

/** The abbreviations Parliament uses for its initiatives' types. */
const INITIATIVE_TYPES: Record<string, string> = {
  PJL: "Projeto de Lei",
  PPL: "Proposta de Lei",
  PJR: "Projeto de Resolução",
  PPR: "Proposta de Resolução",
};

/**
 * "1843C" (or "1843-c"), "n.º 398" or "PPL 398": a number the reader may have copied, or null for words. `type` is the initiative type
 * its abbreviation names, when it has one (then it can't be a Budget proposal).
 */
export function referenceOf(input: string): { number: string; type: string | null } | null {
  // A Budget number may come with a dash or a space before its letter: "1843-c", "1843 C".
  const match = input.trim().match(/^(?:(PJL|PPL|PJR|PPR)\s*)?(?:n\.?\s*º\s*)?(\d{1,5})(?:[\s-]?([a-z]))?$/i);
  if (!match) return null;
  return { number: `${match[2]}${match[3] ?? ""}`.toUpperCase(), type: match[1] ? INITIATIVE_TYPES[match[1].toUpperCase()]! : null };
}

/** An exact reference shows once, at the top: it's left out of its own section below. */
export function withoutExact<T extends { key: string; hits: SearchHit[] }>(groups: T[]): T[] {
  const exactHrefs = new Set(groups.find((entry) => entry.key === "exato")?.hits.map((hit) => hit.href));
  if (exactHrefs.size === 0) return groups;
  return groups.flatMap((entry) => {
    if (entry.key === "exato") return [entry];
    const hits = entry.hits.filter((hit) => !exactHrefs.has(hit.href));
    return hits.length > 0 ? [{ ...entry, hits }] : [];
  });
}
