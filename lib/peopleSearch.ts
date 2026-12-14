import { localOfficialPath, type LocalOfficialHit } from "@/lib/api/localOfficials";
import { fold } from "@/lib/format";

/**
 * The search page's people (/procurar): deputies matched here and everyone elected locally from the API, page by page
 * (backend docs/places-api.md "GET /local-officials/search"). Both are ranked the way the API ranks names, so the best
 * name comes first whatever kind of person it is.
 */

/** How well a name matches: [the exact full name, whole words, word starts], each higher is better. */
export type NameScore = [exact: number, whole: number, starts: number];

export type PeopleHit = { title: string; meta: string | null; href: string };
export type RankedHit = PeopleHit & { score: NameScore };

const words = (text: string) =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** The API's order: the exact full name, then more whole words, then more word starts ("mar" starts "Marlene"). */
export function nameScore(name: string, query: string): NameScore {
  const inName = words(name);
  const asked = words(query);
  const exact = inName.join(" ") === asked.join(" ") ? 1 : 0;
  const whole = asked.filter((word) => inName.includes(word)).length;
  const starts = asked.filter((word) => inName.some((part) => part.startsWith(word))).length;
  return [exact, whole, starts];
}

/** Positive when `a` matches better than `b`, 0 for as well. */
export const compareScores = (a: NameScore, b: NameScore) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/**
 * Deputies (best first) woven into the local names loaded so far (in the API's order): a deputy goes before a local name
 * it matches at least as well. While more pages are to come (`done` false), deputies weaker than the last local name
 * loaded wait, since they may belong after the next page. The same result (name, page and role) appears once.
 */
export function mergePeople(deputies: RankedHit[], locals: RankedHit[], done: boolean): RankedHit[] {
  const merged: RankedHit[] = [];
  let next = 0;
  for (const local of locals) {
    while (next < deputies.length && compareScores(deputies[next]!.score, local.score) >= 0) merged.push(deputies[next++]!);
    merged.push(local);
  }
  if (done) merged.push(...deputies.slice(next));
  const seen = new Set<string>();
  return merged.filter((item) => {
    // The role too: one page lists several people (a place's councils), and one person can sit on two bodies.
    const key = `${item.title}|${item.href}|${item.meta ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Best match first, as the API orders its own answer. */
export const byScore = (items: RankedHit[]) => [...items].sort((a, b) => compareScores(b.score, a.score));

/**
 * What the people list starts with (the server's answer) and needs to load more in the browser: every matching deputy,
 * the first page of local names, the cursor to the next, every local match counted, and the parties' acronyms.
 */
export type PeopleStart = {
  q: string;
  deputies: RankedHit[];
  locals: RankedHit[];
  nextCursor: string | null;
  localTotal: number;
  acronyms: Record<string, string>;
};

const BODIES = { CM: "Câmara Municipal", AM: "Assembleia Municipal", AF: "Assembleia de Freguesia" } as const;

/** «Presidente da Junta de Freguesia de Margaride (Felgueiras) · PS»: what they were elected to, and the list. */
function localMeta(item: LocalOfficialHit, acronyms: Record<string, string>): string {
  const where = `${item.place.name}${item.municipality ? ` (${item.municipality.name})` : ""}`;
  const body =
    item.president && item.organ === "CM"
      ? `Presidente da Câmara Municipal de ${where}`
      : item.president && item.organ === "AF"
        ? `Presidente da Junta de Freguesia de ${where}`
        : `${BODIES[item.organ]} de ${where}`;
  const list = item.parties.map((slug) => acronyms[slug] ?? slug.toUpperCase()).join(", ") || item.label || item.list;
  return list ? `${body} · ${list}` : body;
}

/** Someone elected locally, as a result: a mayor links to their page, anyone else to their place's councils. */
export function localHit(item: LocalOfficialHit, q: string, acronyms: Record<string, string>): RankedHit {
  return {
    title: item.name,
    meta: localMeta(item, acronyms),
    href: item.localOfficialId ? localOfficialPath(item.localOfficialId) : `/sitios/${item.place.key}#orgaos`,
    score: nameScore(item.name, q),
  };
}
