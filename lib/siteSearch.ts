import { getAgenda } from "@/lib/api/agenda";
import { getBudgetProposals, getBudgets, searchBudgetProposals } from "@/lib/api/budget";
import { getEditorial, getFeedPage, getGovernment, getInitiatives, getParliament, getParties } from "@/lib/api/client";
import { getContracts } from "@/lib/api/contracts";
import { getBoards, getThreads } from "@/lib/api/forums";
import { localOfficialPath, searchLocalOfficialsPage } from "@/lib/api/localOfficials";
import { getPlaces } from "@/lib/api/places";
import { getEpisodes } from "@/lib/api/podcast";
import { getStories, storyPath } from "@/lib/api/stories";
import { searchVotes } from "@/lib/api/votes";
import { KIND_LABELS } from "@/lib/agenda";
import { editorialPath } from "@/lib/editorial";
import { FEATURES } from "@/lib/features";
import { fold, formatDate } from "@/lib/format";
import { initiativePath } from "@/lib/initiatives";
import { partyPath } from "@/lib/parties";
import type { Government, GovernmentMember } from "@/lib/types";
import { referenceOf, SEARCH_SECTIONS, searchQuery, withoutExact, type SearchHit, type SearchSectionKey } from "@/lib/searchSections";

export { MIN_QUERY, MORE_LIMIT, type SearchHit } from "@/lib/searchSections";
import { byScore, localHit, mergePeople, nameScore, type PeopleStart, type RankedHit } from "@/lib/peopleSearch";

/**
 * One search across the site (/procurar): each section the API can already search (news, stories, initiatives, the
 * Budget, contracts, the forum) asked together, and the lists we have whole (deputies, mayors, places, parties)
 * matched here. A few hits per section; a section that fails is left out, and only all of them failing is an error.
 * Anyone elected locally comes from the backend's name search; an older API without it still has the mayors.
 */

/** `people`: only for Pessoas, what «Ver mais pessoas» needs to load the rest in the browser. */
export type SearchGroup = { key: string; label: string; hits: SearchHit[]; more: string | null; people?: PeopleStart };
export type SiteSearch = { state: "too_short" } | { state: "error" } | { state: "done"; groups: SearchGroup[] };

const SHOWN = 5;

/** Every word of the query is in the text, accents and case ignored, parts of words too. */
export function matchesAll(text: string, query: string): boolean {
  const haystack = fold(text);
  return fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

/** Names starting with the query first, then the rest as they came. */
const byStart = <T>(items: T[], name: (item: T) => string, query: string) => {
  const start = fold(query.trim());
  return [...items].sort((a, b) => Number(fold(name(b)).startsWith(start)) - Number(fold(name(a)).startsWith(start)));
};

const LEVELS = { district: "Distrito", municipality: "Município", parish: "Freguesia" } as const;

/** Everyone matching, best name first: deputies matched here, people elected locally from the API's first page. */
async function people(q: string, limit = SHOWN): Promise<{ hits: SearchHit[]; people: PeopleStart }> {
  const [parliament, local, parties, government] = await Promise.all([
    getParliament().catch(() => null),
    searchLocalOfficialsPage(q, { limit: limit * 2 }).catch(() => null),
    getParties().catch(() => []),
    getGovernment().catch(() => null),
  ]);
  // Without the local search (an older API), the mayors from the places list.
  const municipalities = local ? null : await getPlaces({ level: "municipality" }).catch(() => null);
  if (!parliament && !local && !municipalities) throw new Error("people unavailable");
  const acronyms = Object.fromEntries(parties.map((party) => [party.slug, party.acronym]));
  // Deputies and the Government in office, ranked together by how well the name matches.
  const deputies = byScore([
    ...(parliament?.deputies ?? [])
      .filter((deputy) => matchesAll(deputy.name, q))
      .map((deputy) => ({
        title: deputy.name,
        meta: [`Deputado à Assembleia da República`, deputy.group, deputy.constituency].filter(Boolean).join(" · "),
        href: `/deputados/${deputy.id}`,
        score: nameScore(deputy.name, q),
      })),
    ...governmentMembers(government)
      .filter((member) => matchesAll(member.name, q))
      .map((member) => ({ title: member.name, meta: member.title, href: `/governo/${member.id}`, score: nameScore(member.name, q) })),
  ]);
  const mayors: RankedHit[] = byScore(
    (municipalities ?? [])
      .filter((place) => place.mayor && matchesAll(place.mayor.name, q))
      .map((place) => {
        const mayor = place.mayor!;
        const list = mayor.parties.map((slug) => acronyms[slug] ?? slug.toUpperCase()).join(", ") || mayor.label;
        return {
          title: mayor.name,
          meta: `Presidente da Câmara Municipal de ${place.name}${list ? ` · ${list}` : ""}`,
          href: mayor.id ? localOfficialPath(mayor.id) : `/sitios/${place.key}`,
          score: nameScore(mayor.name, q),
        };
      }),
  );
  const locals = local ? local.items.map((item) => localHit(item, q, acronyms)) : mayors;
  const nextCursor = local?.nextCursor ?? null;
  const start: PeopleStart = { q, deputies, locals, nextCursor, localTotal: local?.total ?? mayors.length, acronyms };
  const hits = mergePeople(deputies, locals, nextCursor === null).map(({ title, meta, href }) => ({ title, meta, href }));
  return { hits, people: start };
}

/** Everyone in the Government now: the Prime Minister, the ministers and the secretaries of state, each once. */
function governmentMembers(government: Government | null): GovernmentMember[] {
  if (!government) return [];
  const all = [
    government.primeMinister,
    ...government.ministries.flatMap((ministry) => [ministry.minister, ...ministry.secretaries]),
  ].filter((member): member is GovernmentMember => member !== null);
  return [...new Map(all.map((member) => [member.id, member])).values()];
}

async function places(q: string): Promise<SearchHit[]> {
  const [districts, municipalities, parishes] = await Promise.all(
    (["district", "municipality", "parish"] as const).map((level) => getPlaces({ level }).catch(() => null)),
  );
  if (!districts && !municipalities && !parishes) throw new Error("places unavailable");
  const names = new Map([...(districts ?? []), ...(municipalities ?? [])].map((place) => [place.key, place.name]));
  const all = [...(districts ?? []), ...(municipalities ?? []), ...(parishes ?? [])].filter((place) => matchesAll(place.name, q));
  return byStart(all, (place) => place.name, q).map((place) => {
    const parent = place.parentKey ? names.get(place.parentKey) : undefined;
    const level = LEVELS[place.level as keyof typeof LEVELS] ?? null;
    const where = parent ? (place.level === "municipality" ? `distrito de ${parent}` : parent) : null;
    return { title: place.name, meta: [level, where].filter(Boolean).join(" · ") || null, href: `/sitios/${place.key}` };
  });
}

async function parties(q: string): Promise<SearchHit[]> {
  return (await getParties())
    .filter((party) => matchesAll(`${party.acronym} ${party.name}`, q))
    .map((party) => ({ title: party.name, meta: party.acronym, href: partyPath(party.slug) }));
}

async function news(q: string, limit = SHOWN): Promise<SearchHit[]> {
  const page = await getFeedPage({ q, limit });
  return page.articles.map((article) => ({
    title: article.title,
    meta: [article.source, formatDate(article.publishedAt)].filter(Boolean).join(" · "),
    href: `/article/${article.id}`,
  }));
}

async function stories(q: string, limit = SHOWN): Promise<SearchHit[]> {
  const page = await getStories({ q, limit });
  return page.stories.map((story) => ({ title: story.title, meta: `${story.sourceCount} jornais`, href: storyPath(story) }));
}

type InitiativeItem = Awaited<ReturnType<typeof getInitiatives>>["initiatives"][number];
const initiativeHit = (item: InitiativeItem): SearchHit => ({
  title: item.title,
  meta: [item.type, item.number ? `n.º ${item.number}` : null].filter(Boolean).join(" · ") || null,
  href: initiativePath(item.id),
});

async function initiatives(q: string, limit = SHOWN): Promise<SearchHit[]> {
  return (await getInitiatives({ q, limit })).initiatives.map(initiativeHit);
}

type ProposalItem = Awaited<ReturnType<typeof getBudgetProposals>>["items"][number];
const proposalHit = (item: ProposalItem): SearchHit => ({
  title: item.title,
  meta: `OE ${item.year} · proposta n.º ${item.number}`,
  href: `/orcamento/${item.year}/proposta/${item.id}`,
});

/**
 * Budget proposals matching, from every year (an exact number first, then the newest year). An older API without that
 * search: this year's Budget only. Null when there's no Budget with proposals.
 */
async function budget(q: string, limit = SHOWN): Promise<{ items: ProposalItem[] } | null> {
  const everyYear = await searchBudgetProposals(q, limit);
  if (everyYear) return { items: everyYear.items };
  const budgets = await getBudgets();
  const current = budgets?.items.find((item) => item.proposals > 0);
  if (!current) return null;
  return { items: (await getBudgetProposals(current.year, { q, limit })).items };
}

/** Plenary votes, each naming its initiative's type and number (several types share numbers). */
async function votes(q: string, limit = SHOWN): Promise<SearchHit[] | null> {
  const found = await searchVotes(q, limit);
  return (
    found?.map((vote) => ({
      title: vote.initiative.title,
      meta:
        [
          formatDate(vote.date),
          vote.phase,
          vote.result,
          vote.initiative.number ? `${vote.initiative.type} n.º ${vote.initiative.number}` : vote.initiative.type,
        ]
          .filter(Boolean)
          .join(" · ") || null,
      href: initiativePath(vote.initiative.id),
    })) ?? null
  );
}

async function blog(q: string, limit = SHOWN): Promise<SearchHit[]> {
  const page = await getEditorial({ q, limit });
  return page.items.map((post) => ({ title: post.title, meta: formatDate(post.publishedAt), href: editorialPath(post.slug) }));
}

/** Upcoming events only, as the agenda lists them; null while the API has no calendar. */
async function agenda(q: string, limit = SHOWN): Promise<SearchHit[] | null> {
  const page = await getAgenda({ q, limit });
  return (
    page?.items.map((item) => ({
      title: item.title,
      meta: [KIND_LABELS[item.kind].label, formatDate(item.start)].filter(Boolean).join(" · "),
      href: `/agenda#evento-${item.id}`,
    })) ?? null
  );
}

/** Every episode whose title has the words, searched by the API. */
async function podcast(q: string, limit = SHOWN): Promise<SearchHit[]> {
  return (await getEpisodes(limit, q)).map((episode) => ({ title: episode.title, meta: "Podcast", href: episode.url! }));
}

/** What carries exactly that number: this year's Budget proposals and Parliament's initiatives. */
async function exact(q: string): Promise<SearchHit[] | null> {
  const reference = referenceOf(q);
  if (!reference) return null;
  const [proposals, found] = await Promise.all([
    reference.type ? null : budget(reference.number),
    /^\d+$/.test(reference.number) ? getInitiatives({ q: reference.number, limit: 20 }) : null,
  ]);
  const fromBudget = (proposals?.items ?? [])
    .filter((item) => item.number.replace(/[\s-]+/g, "").toUpperCase() === reference.number)
    .map(proposalHit);
  const fromParliament = (found?.initiatives ?? [])
    .filter((item) => item.number === reference.number && (!reference.type || item.type === reference.type))
    .map(initiativeHit);
  return [...fromBudget, ...fromParliament];
}

async function contracts(q: string, limit = SHOWN): Promise<SearchHit[]> {
  const page = await getContracts({ q, limit });
  return page.items.map((item) => ({
    title: item.object,
    meta: [item.entities[0]?.name, formatDate(item.signedAt ?? item.publishedAt)].filter(Boolean).join(" · ") || null,
    href: `/contratos/${encodeURIComponent(item.id)}`,
  }));
}

async function forum(q: string, limit = SHOWN): Promise<SearchHit[]> {
  const boards = await getBoards();
  const found = await Promise.all(
    boards.map(async (board) =>
      ((await getThreads(board.board, { q, limit: Math.max(3, Math.ceil(limit / 2)) }).catch(() => null))?.items ?? []).map((thread) => ({
        thread,
        board,
      })),
    ),
  );
  return found
    .flat()
    .slice(0, limit)
    .map(({ thread, board }) => ({ title: thread.title, meta: `Fórum · ${board.name}`, href: `/forum/${board.board}/${thread.id}` }));
}

type Found = { hits: SearchHit[]; more: string | null; people?: PeopleStart } | null;

const RUN: Record<SearchSectionKey, (q: string, limit: number) => Promise<Found>> = {
  exato: async (q) => {
    const hits = await exact(q);
    return hits ? { hits, more: null } : null;
  },
  orcamento: async (q, limit) => {
    const found = await budget(q, limit);
    return found ? { hits: found.items.map(proposalHit), more: `/orcamento?q=${encodeURIComponent(q)}#propostas` } : null;
  },
  iniciativas: async (q, limit) => ({ hits: await initiatives(q, limit), more: `/iniciativas?q=${encodeURIComponent(q)}` }),
  votacoes: async (q, limit) => {
    const hits = await votes(q, limit);
    return hits ? { hits, more: null } : null;
  },
  pessoas: async (q, limit) => ({ ...(await people(q, limit)), more: null }),
  partidos: async (q) => ({ hits: await parties(q), more: null }),
  noticias: async (q, limit) => ({ hits: await news(q, limit), more: `/?q=${encodeURIComponent(q)}` }),
  historias: async (q, limit) => (FEATURES.stories ? { hits: await stories(q, limit), more: null } : null),
  blog: async (q, limit) => ({ hits: await blog(q, limit), more: `/editorial?q=${encodeURIComponent(q)}` }),
  podcast: async (q, limit) => ({ hits: await podcast(q, limit), more: null }),
  agenda: async (q, limit) => {
    const hits = await agenda(q, limit);
    return hits ? { hits, more: null } : null;
  },
  contratos: async (q, limit) => ({ hits: await contracts(q, limit), more: `/contratos?q=${encodeURIComponent(q)}` }),
  sitios: async (q) => ({ hits: await places(q), more: null }),
  forum: async (q) => ({ hits: await forum(q), more: null }),
};

/** The sections, in the order they're shown (lib/searchSections.ts), each with how it's searched. */
export const SEARCH_GROUPS = SEARCH_SECTIONS.map((section) => ({ ...section, run: RUN[section.key] }));

/**
 * `only`: one section on its own (the palette asks for each separately, to show the first as soon as it comes).
 * `limit`: how many per section, 5 unless the palette's «Mostrar mais» asks for up to MORE_LIMIT.
 */
export async function searchSite(input: string, { only, limit = SHOWN }: { only?: string; limit?: number } = {}): Promise<SiteSearch> {
  const q = searchQuery(input);
  if (!q) return { state: "too_short" };
  const asks = only ? SEARCH_GROUPS.filter((ask) => ask.key === only) : SEARCH_GROUPS;
  const settled = await Promise.allSettled(asks.map((ask) => ask.run(q, limit)));
  // A section that doesn't apply (no exact reference, stories off) answers null: only failures of the rest are an error.
  const applicable = settled.filter((entry) => entry.status === "rejected" || entry.value !== null);
  if (applicable.length > 0 && applicable.every((entry) => entry.status === "rejected")) return { state: "error" };
  const groups = asks.flatMap((ask, index) => {
    const entry = settled[index]!;
    if (entry.status !== "fulfilled" || !entry.value || entry.value.hits.length === 0) return [];
    const { hits, more, people: start } = entry.value;
    return [{ key: ask.key, label: ask.label, hits: hits.slice(0, limit), more, ...(start ? { people: start } : {}) }];
  });
  return { state: "done", groups: withoutExact(groups) };
}
