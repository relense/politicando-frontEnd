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
 * loaded wait, since they may belong after the next page. The same person and page appear once.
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
    const key = `${item.title}|${item.href}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Best match first, as the API orders its own answer. */
export const byScore = (items: RankedHit[]) => [...items].sort((a, b) => compareScores(b.score, a.score));
