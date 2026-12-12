import { z } from "zod";
import { ApiError, cached, daily, fiveMinutes, hourly, request, searchOf } from "./client";
import { formatNumber, formatPercent } from "@/lib/format";
import { safeHttpUrl } from "./mappers";
import { displayName, isPersonNif, tidyName } from "@/lib/partyNames";

/*
 * Public contracts from Portal BASE (IMPIC's open data). Amounts are euros without VAT, as BASE publishes them, and
 * texts are shown exactly as published. See docs/contracts-api.md in the backend.
 */

export const PROCEDURE_KINDS = [
  "direct_award",
  "direct_award_simplified",
  "prior_consultation",
  "public_tender",
  "limited_tender",
  "framework_agreement",
  "excluded",
  "special_sectors",
  "negotiation",
  "other",
] as const;
export type ProcedureKind = (typeof PROCEDURE_KINDS)[number];

/** Ajustes diretos, the simplified ones included. */
export const DIRECT_AWARDS: readonly ProcedureKind[] = ["direct_award", "direct_award_simplified"];

/** How open a procedure is to competition: anyone can bid, only invited companies, or neither applies. */
export type Competition = "open" | "limited" | "other";

export function competitionOf(kind: string): Competition {
  if (kind === "public_tender" || kind === "limited_tender") return "open";
  if (kind === "direct_award" || kind === "direct_award_simplified" || kind === "prior_consultation") return "limited";
  return "other";
}

// ---- Schemas -------------------------------------------------------------------------------------------------

// `person`: asked of the backend for contract parties and rankings; when sent, it wins over the NIF rule.
const personFlag = z.boolean().nullish().catch(null);
const partySchema = z.object({ nif: z.string(), name: z.string(), person: personFlag });

const summarySchema = z.object({
  id: z.string(),
  object: z.string(),
  procedure: z.object({ kind: z.string(), label: z.string(), published: z.string().nullish() }),
  contractTypes: z.array(z.string()).default([]),
  price: z.number().nullish(),
  publishedAt: z.string().nullish(),
  signedAt: z.string().nullish(),
  entities: z.array(partySchema).default([]),
  suppliers: z.array(partySchema).default([]),
  places: z.array(z.string()).default([]),
  baseUrl: z.string().nullish(),
  // Lists send it too now (docs/contracts-api.md); an older API without it still gives a list.
  cpv: z.object({ code: z.string(), description: z.string().nullish() }).nullish().catch(null),
});

const detailSchema = summarySchema.extend({
  description: z.string().nullish(),
  procedureExplained: z.string().nullish(),
  basePrice: z.number().nullish(),
  effectivePrice: z.number().nullish(),
  deadlineDays: z.number().nullish(),
  municipalities: z.array(z.object({ key: z.string(), name: z.string() })).default([]),
  legalBasis: z.string().nullish(),
  directAwardReason: z.string().nullish(),
  frameworkAgreement: z.string().nullish(),
  centralized: z.boolean().nullish(),
  invited: z.number().nullish(),
  documentsUrl: z.string().nullish(),
  status: z.string().nullish(),
});

const pageSchema = z.object({ items: z.array(summarySchema), nextCursor: z.string().nullish() });

const proceduresSchema = z.object({
  items: z.array(z.object({ kind: z.string(), label: z.string(), plain: z.string().nullish(), count: z.number(), total: z.number() })),
});

const groupSchema = z.object({ key: z.string(), label: z.string(), count: z.number(), total: z.number(), person: personFlag });

const statsSchema = z.object({
  by: z.string(),
  items: z.array(groupSchema),
  totals: z.object({ count: z.number(), total: z.number() }),
  updatedAt: z.string().nullish(),
  source: z.string().nullish(),
});

// The breakdowns came later (docs/contracts-api.md): an older API without them still gives a page.
const breakdown = <T extends z.ZodTypeAny>(item: T) => z.array(item).nullish().catch(null);
const sideSchema = z.object({
  count: z.number(),
  total: z.number(),
  directAwards: z.number(),
  directAwardTotal: z.number().nullish().catch(null),
  byProcedure: breakdown(z.object({ kind: z.string(), label: z.string(), count: z.number(), total: z.number() })),
  byYear: breakdown(z.object({ year: z.number().int(), count: z.number(), total: z.number() })),
  byCpv: breakdown(z.object({ division: z.string().nullable(), count: z.number(), total: z.number() })),
  consortium: z.object({ count: z.number(), total: z.number() }).nullish().catch(null),
  counterparts: z.array(groupSchema).default([]),
});

const contractPartySchema = z.object({
  nif: z.string(),
  name: z.string(),
  person: z.boolean().nullish().catch(null),
  asEntity: sideSchema,
  asSupplier: sideSchema,
  latest: z.array(summarySchema).default([]),
});

const placeSchema = z.object({ key: z.string(), name: z.string(), level: z.string().nullish() });

// ---- Types ---------------------------------------------------------------------------------------------------

/** A public body or a company. `nif` is null when BASE publishes none, common for private individuals. */
export type ContractParty = { nif: string | null; name: string };

export type ContractSummary = {
  id: string;
  object: string;
  procedure: { kind: string; label: string; published: string | null };
  contractTypes: string[];
  price: number | null;
  publishedAt: string | null;
  signedAt: string | null;
  entities: ContractParty[];
  suppliers: ContractParty[];
  places: string[];
  baseUrl: string | null;
  /** The main CPV: what the contract buys. */
  cpv: { code: string; description: string | null } | null;
};

export type ContractDetail = ContractSummary & {
  description: string | null;
  procedureExplained: string | null;
  basePrice: number | null;
  effectivePrice: number | null;
  deadlineDays: number | null;
  municipalities: { key: string; name: string }[];
  legalBasis: string | null;
  directAwardReason: string | null;
  frameworkAgreement: string | null;
  centralized: boolean;
  invited: number | null;
  documentsUrl: string | null;
  status: string | null;
};

export type ContractPage = { items: ContractSummary[]; nextCursor: string | null };
export type ProcedureTotal = { kind: string; label: string; plain: string | null; count: number; total: number };
export type ContractGroup = { key: string; label: string; count: number; total: number };
export type ContractStats = {
  by: string;
  items: ContractGroup[];
  totals: { count: number; total: number };
  updatedAt: string | null;
  source: string | null;
};
/** One side of a NIF: as a buyer (public body) or as a supplier. Null or empty: an older API without that figure. */
export type ContractSide = {
  count: number;
  total: number;
  directAwards: number;
  /** Euros in ajustes diretos, simplified ones included. */
  directAwardTotal: number | null;
  byProcedure: { kind: string; label: string; count: number; total: number }[];
  byYear: { year: number; count: number; total: number }[];
  /** By the main CPV's division (first 2 digits); null for contracts without one. */
  byCpv: { division: string | null; count: number; total: number }[];
  /** Contracts with more than one supplier; each supplier counts the full price. */
  consortium: { count: number; total: number } | null;
  counterparts: ContractGroup[];
};
export type ContractPartyDetail = {
  nif: string;
  /** For reading (`displayName`); `rawName` is the name as BASE publishes it. */
  name: string;
  rawName: string;
  /** A private individual: only the list is shown, no summary or comparisons. */
  person: boolean;
  asEntity: ContractSide;
  asSupplier: ContractSide;
  latest: ContractSummary[];
};

// ---- Mappers -------------------------------------------------------------------------------------------------

/**
 * A private individual's NIF is dropped here, before anything reaches a page: the API's `person` flag when it sends
 * one, else the NIF rule (`isPersonNif`). A party with no NIF is most often a person too, so its name gets no accents.
 */
const isPerson = (nif: string, person: boolean | null | undefined) => person ?? isPersonNif(nif);

const mapParty = (party: z.infer<typeof partySchema>): ContractParty => {
  const person = isPerson(party.nif, party.person);
  const nif = !person && /^\d{9}$/.test(party.nif) ? party.nif : null;
  return { nif, name: displayName(party.name, { person: person || nif === null }) };
};

/** A ranking row: a private individual keeps their row, without the NIF (the rows are keyed by position). */
const mapGroup = (group: z.infer<typeof groupSchema>): ContractGroup => {
  const person = isPerson(group.key, group.person);
  return {
    key: person ? "" : group.key,
    label: displayName(group.label, { person: person || !/^\d{9}$/.test(group.key) }),
    count: group.count,
    total: group.total,
  };
};

export function mapContractSummary(item: z.infer<typeof summarySchema>): ContractSummary {
  return {
    id: item.id,
    object: item.object,
    procedure: { kind: item.procedure.kind, label: item.procedure.label, published: item.procedure.published ?? null },
    contractTypes: item.contractTypes,
    price: item.price ?? null,
    publishedAt: item.publishedAt ?? null,
    signedAt: item.signedAt ?? null,
    entities: item.entities.map(mapParty),
    suppliers: item.suppliers.map(mapParty),
    places: item.places,
    baseUrl: safeHttpUrl(item.baseUrl),
    cpv: item.cpv ? { code: item.cpv.code, description: item.cpv.description ?? null } : null,
  };
}

export function mapContractDetail(item: z.infer<typeof detailSchema>): ContractDetail {
  return {
    ...mapContractSummary(item),
    // Often just the object again; kept only when it says something more.
    description: item.description && item.description.trim() !== item.object.trim() ? item.description : null,
    procedureExplained: item.procedureExplained ?? null,
    basePrice: item.basePrice ?? null,
    effectivePrice: item.effectivePrice ?? null,
    deadlineDays: item.deadlineDays ?? null,
    municipalities: item.municipalities.filter((place) => /^LOCAL-\d{6}$/.test(place.key)),
    legalBasis: item.legalBasis ?? null,
    directAwardReason: item.directAwardReason ?? null,
    frameworkAgreement: item.frameworkAgreement ?? null,
    centralized: item.centralized ?? false,
    invited: item.invited ?? null,
    documentsUrl: safeHttpUrl(item.documentsUrl),
    status: item.status?.trim() || null,
  };
}

// ---- Client --------------------------------------------------------------------------------------------------

export type ContractFilters = {
  procedure?: string;
  entity?: string;
  supplier?: string;
  place?: string;
  q?: string;
  from?: string;
  to?: string;
  /** The main CPV: a division ("72") or a full code ("72000000-5"). */
  cpv?: string;
};

export type ContractQuery = ContractFilters & { sort?: "date" | "price"; limit?: number; cursor?: string };

export async function getContracts(query: ContractQuery = {}): Promise<ContractPage> {
  const result = await request(`/contracts${searchOf(query)}`, pageSchema, cached);
  return { items: result.items.map(mapContractSummary), nextCursor: result.nextCursor ?? null };
}

/** How a contract's similar ones were found: how broad a category was needed, and how close in value. */
export type SimilarContracts = {
  items: ContractSummary[];
  /** "code": the same full CPV; "category": its first 5 digits; "division": its first 2 (the broadest). */
  scope: "code" | "category" | "division";
  /** "similar": within 0.25× to 4× its price; "closest": none was, these are the nearest; "unknown": it has no price. */
  value: "similar" | "closest" | "unknown";
};

const SIMILAR = 5;
/** A similar value: from a quarter of the price to four times it. */
const VALUE_WINDOW = 4;
/** At most this many from the contract's own buyer. */
const SAME_BUYER = 2;
/** Enough nearest ones from the API to still have 5 after dropping the contract itself and capping its own buyer. */
const CLOSEST_LIMIT = 20;
const BROADER = { code: 1, category: 2, division: 3 } as const;

const newest = (item: ContractSummary) => item.publishedAt ?? item.signedAt ?? "";

/** Distance in value (a ratio, so 2× and ½ are as far), the window test, and the pick: nearest, then newest, own buyer capped. */
function similarRanking(contract: ContractSummary) {
  const price = contract.price;
  const distance = (item: ContractSummary) =>
    price === null ? 0 : item.price === null || item.price <= 0 || price <= 0 ? Infinity : Math.abs(Math.log(item.price / price));
  const similar = (item: ContractSummary) => price === null || distance(item) <= Math.log(VALUE_WINDOW);
  const own = new Set(contract.entities.map((party) => party.nif).filter(Boolean));
  const pick = (items: ContractSummary[]) => {
    const ranked = [...items].sort((a, b) => distance(a) - distance(b) || newest(b).localeCompare(newest(a)));
    let fromOwn = 0;
    return ranked
      .filter((item) => {
        if (!item.entities.some((party) => party.nif && own.has(party.nif))) return true;
        return ++fromOwn <= SAME_BUYER;
      })
      .slice(0, SIMILAR);
  };
  return { similar, pick };
}

/**
 * "Contratos parecidos": the nearest in value from the API (`sort=closest&price=`), over the last 3 years, with the
 * same full CPV, then its 5-digit category, then its division, until 5 are of a similar value. Never itself, at most 2
 * from the same buyer. When none is of a similar value, the nearest ones, and the page says so. A contract without a
 * price, or an API that doesn't sort by closeness yet (400), gets the newest with the same code ranked here instead.
 * Kept a day like the contract page. Null when the API is busy or failing (after one more try): unknown, not «none»,
 * and the page is then kept 5 minutes, not a day.
 */
export async function getSimilarContracts(contract: ContractSummary): Promise<SimilarContracts | null> {
  if (!contract.cpv) return { items: [], scope: "code", value: contract.price === null ? "unknown" : "similar" };
  const since = new Date();
  since.setFullYear(since.getFullYear() - 3);
  const from = since.toISOString().slice(0, 10);
  try {
    const nearest =
      contract.price !== null && contract.price > 0 ? await closestFromApi(contract, contract.cpv.code, contract.price, from) : null;
    return nearest ?? (await similarFromNewest(contract, contract.cpv.code, from));
  } catch (error) {
    if (unavailable(error)) return null;
    throw error;
  }
}

/** Wait this long before asking again: the API answers 503 busy at once when its sort=closest queue is full. */
export const RETRY_AFTER_MS = 1000;

/** Not a refusal of the query (4xx) but the API busy, failing or down: worth one more try, and never a sign of «none». */
const unavailable = (error: unknown) => error instanceof ApiError && (error.status === null || error.status >= 500);

/**
 * A similar-contracts query, asked once more a second later when the API is busy or failing. The second try is kept
 * 5 minutes: a page is kept no longer than its quickest request, so a page drawn under load is drawn again soon.
 */
async function askSimilar(path: string): Promise<ContractSummary[]> {
  const ask = (init: typeof daily) => request(path, pageSchema, init).then((page) => page.items.map(mapContractSummary));
  try {
    return await ask(daily);
  } catch (error) {
    if (!unavailable(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    return ask(fiveMinutes);
  }
}

async function closestFromApi(contract: ContractSummary, code: string, price: number, from: string): Promise<SimilarContracts | null> {
  const { similar, pick } = similarRanking(contract);
  const scopes = [
    ["code", code],
    ["category", code.slice(0, 5)],
    ["division", code.slice(0, 2)],
  ] as const;
  const scopeOf = new Map<string, SimilarContracts["scope"]>();
  const candidates: ContractSummary[] = [];
  for (const [scope, cpv] of scopes) {
    // One scope at a time, and only while too few are found: each is a heavy query for the API.
    let items: ContractSummary[];
    try {
      items = await askSimilar(`/contracts${searchOf({ cpv, sort: "closest", price, from, limit: CLOSEST_LIMIT })}`);
    } catch (error) {
      // An API without `sort=closest` (or a 5-digit cpv) yet: the page ranks the newest itself.
      if (error instanceof ApiError && error.status === 400) return scope === "code" ? null : finish();
      if (unavailable(error)) throw error;
      items = [];
    }
    for (const item of items) {
      if (item.id === contract.id || scopeOf.has(item.id)) continue;
      scopeOf.set(item.id, scope);
      candidates.push(item);
    }
    if (pick(candidates.filter(similar)).length >= SIMILAR) break;
  }
  return finish();

  function finish(): SimilarContracts {
    const close = pick(candidates.filter(similar));
    // Nothing of a similar value: the nearest ones, never presented as similar.
    const items = close.length > 0 ? close : pick(candidates);
    const scope = items.reduce<SimilarContracts["scope"]>((broadest, item) => {
      const own = scopeOf.get(item.id) ?? "code";
      return BROADER[own] > BROADER[broadest] ? own : broadest;
    }, "code");
    return { items, scope, value: close.length > 0 ? "similar" : "closest" };
  }
}

/** The way before `sort=closest`: the 50 newest with the same code, then its division when too few are of a similar value. */
async function similarFromNewest(contract: ContractSummary, code: string, from: string): Promise<SimilarContracts> {
  const { similar, pick } = similarRanking(contract);
  const price = contract.price;
  // Busy or failing throws (unknown); a refused query is none.
  const ask = (cpv: string) =>
    askSimilar(`/contracts${searchOf({ cpv, from, limit: 50 })}`)
      .then((items) => items.filter((item) => item.id !== contract.id))
      .catch((error: unknown) => {
        if (unavailable(error)) throw error;
        return [] as ContractSummary[];
      });
  const byCode = await ask(code);
  const fromCode = new Set(byCode.map((item) => item.id));
  const candidates =
    byCode.filter(similar).length >= SIMILAR
      ? byCode
      : [...byCode, ...(await ask(code.slice(0, 2))).filter((item) => !fromCode.has(item.id))];
  const close = pick(candidates.filter(similar));
  const items = close.length > 0 || price === null ? close : pick(candidates);
  return {
    items,
    scope: items.some((item) => !fromCode.has(item.id)) ? "division" : "code",
    value: price === null ? "unknown" : close.length > 0 ? "similar" : "closest",
  };
}

export async function getContract(id: string): Promise<ContractDetail> {
  return mapContractDetail(await request(`/contracts/${encodeURIComponent(id)}`, detailSchema, daily));
}

export async function getProcedureTotals(filters: ContractFilters = {}): Promise<ProcedureTotal[]> {
  const result = await request(`/contracts/procedures${searchOf(filters)}`, proceduresSchema, hourly);
  return result.items.map((item) => ({ ...item, plain: item.plain ?? null }));
}

export type StatsBy = "year" | "month" | "procedure" | "entity" | "supplier" | "municipality" | "district";

export async function getContractStats(
  by: StatsBy,
  { order, limit, ...filters }: ContractFilters & { order?: "total" | "count"; limit?: number } = {},
): Promise<ContractStats> {
  const result = await request(`/contracts/stats${searchOf({ by, order, limit, ...filters })}`, statsSchema, hourly);
  return { ...result, items: result.items.map(mapGroup), updatedAt: result.updatedAt ?? null, source: safeHttpUrl(result.source) };
}

export async function getContractParty(nif: string): Promise<ContractPartyDetail> {
  const result = await request(`/contracts/parties/${encodeURIComponent(nif)}`, contractPartySchema, cached);
  const side = (raw: z.infer<typeof sideSchema>): ContractSide => ({
    ...raw,
    directAwardTotal: raw.directAwardTotal ?? null,
    byProcedure: raw.byProcedure ?? [],
    byYear: raw.byYear ?? [],
    byCpv: raw.byCpv ?? [],
    consortium: raw.consortium ?? null,
    counterparts: raw.counterparts.map(mapGroup),
  });
  return {
    ...result,
    name: displayName(result.name, { person: result.person ?? false }),
    // As published, only tidied: an embedded NIF never shows, not even in «Nome no BASE».
    rawName: tidyName(result.name),
    person: result.person ?? false,
    asEntity: side(result.asEntity),
    asSupplier: side(result.asSupplier),
    latest: result.latest.map(mapContractSummary),
  };
}

/** The name of a place, for "Contratos em Coimbra". */
export async function getPlaceName(key: string): Promise<string> {
  return (await request(`/places/${encodeURIComponent(key)}`, placeSchema, hourly)).name;
}

// ---- Helpers -------------------------------------------------------------------------------------------------

// Thousands always grouped, 4-digit numbers too ("8 928 €"), the same rule as formatNumber across the site.
const exactEuros = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", useGrouping: "always" });
const wholeEuros = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" });
const oneDecimal = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 1, useGrouping: "always" });
const twoDecimals = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 2, useGrouping: "always" });

/** "906 352,76 €". */
export const formatEuros = (value: number) => exactEuros.format(value);

/** "8,7 mil milhões €", "12,3 milhões €", "230 349 €": short enough for a headline or a ranking. */
export function formatEurosShort(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${oneDecimal.format(value / 1e9)} mil milhões €`;
  if (abs >= 1e6) return `${oneDecimal.format(value / 1e6)} milhões €`;
  return wholeEuros.format(value);
}

/** On the detail pages: "1,01 mil milhões €" (two decimals), "149,1 milhões €", "1 milhão €", "230 349 €". */
export function formatEurosDetail(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${twoDecimals.format(value / 1e9)} mil milhões €`;
  if (abs >= 1e6) {
    const millions = oneDecimal.format(value / 1e6);
    return `${millions} ${millions === "1" ? "milhão" : "milhões"} €`;
  }
  return wholeEuros.format(value);
}

/** The unit to show a big amount in, so a headline number and its unit can be set apart. */
export function eurosScale(value: number): { divisor: number; unit: string } {
  const abs = Math.abs(value);
  if (abs >= 1e9) return { divisor: 1e9, unit: "mil milhões de euros" };
  if (abs >= 1e6) return { divisor: 1e6, unit: "milhões de euros" };
  return { divisor: 1, unit: "euros" };
}

/** "1 contrato", "1 194 contratos". */
export const contractsLabel = (count: number) => `${formatNumber(count)} ${count === 1 ? "contrato" : "contratos"}`;

/** A part of a whole as a percentage, 0 when the whole is empty. */
export const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);

/** The ajustes diretos in a list of procedure totals, and their share of all contracts and of all money. */
export function directAwardTotals(procedures: readonly ProcedureTotal[]) {
  const direct = procedures.filter((item) => DIRECT_AWARDS.includes(item.kind as ProcedureKind));
  const count = direct.reduce((sum, item) => sum + item.count, 0);
  const total = direct.reduce((sum, item) => sum + item.total, 0);
  const allCount = procedures.reduce((sum, item) => sum + item.count, 0);
  const allTotal = procedures.reduce((sum, item) => sum + item.total, 0);
  return { count, total, allCount, allTotal, countShare: share(count, allCount), totalShare: share(total, allTotal) };
}

/** Money and contracts by how open the procedure was to competition. */
export function byCompetition(
  procedures: readonly { kind: string; count: number; total: number }[],
): Record<Competition, { count: number; total: number }> {
  const out: Record<Competition, { count: number; total: number }> = {
    open: { count: 0, total: 0 },
    limited: { count: 0, total: 0 },
    other: { count: 0, total: 0 },
  };
  for (const item of procedures) {
    const group = out[competitionOf(item.kind)];
    group.count += item.count;
    group.total += item.total;
  }
  return out;
}

/** The procedure filter in the address: ajustes diretos by default, "todos" for every procedure. */
export function procedureFilter(value: string | undefined): { value: string; procedure: string | undefined } {
  if (value === "todos") return { value, procedure: undefined };
  if (value && (PROCEDURE_KINDS as readonly string[]).includes(value)) return { value, procedure: value };
  return { value: "direct_award", procedure: "direct_award" };
}

export const isNif = (value: string) => /^\d{9}$/.test(value);
export const isPlaceKey = (value: string) => /^LOCAL-\d{6}$/.test(value);
export const isContractId = (value: string) => /^\d{1,12}$/.test(value);

/** "8,7 mil M€", "312,8 M€", "230 349 €": for narrow columns. */
export function formatEurosCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${oneDecimal.format(value / 1e9)} mil M€`;
  if (abs >= 1e6) return `${oneDecimal.format(value / 1e6)} M€`;
  return wholeEuros.format(value);
}

/** The first and last year an entity has contracts in, or null when the API sends no years. */
export function sideYears(side: ContractSide): { first: number; last: number } | null {
  if (side.byYear.length === 0) return null;
  const years = side.byYear.map((item) => item.year);
  return { first: Math.min(...years), last: Math.max(...years) };
}

/** National shares of direct awards (simplified ones included), by contracts and by value, over all years. */
export type NationalShares = { countShare: number; totalShare: number };

/** Below this many contracts, a share says too little to set beside the national one. */
export const FEW_TO_COMPARE = 10;

/** Closer than this (percentage points), "em linha com" rather than above or below. */
const IN_LINE = 2;

/**
 * "Em resumo": a few plain sentences about one side of an entity, from its figures. Facts only: the share of value by
 * direct award is set beside the national one as above, below or in line, never judged, and not at all for an entity
 * with few contracts. Without the value (an older API), the count, compared by count.
 */
export function partySummary(side: ContractSide, role: "comprador" | "fornecedor", national?: NationalShares | null): string[] {
  const contracts = `${contractsLabel(side.count)} ${side.count === 1 ? "público" : "públicos"}`;
  const top = side.counterparts[0];
  const years = sideYears(side);
  const verb = role === "fornecedor" ? "ganhou" : "celebrou";
  const opening = years ? `Desde ${years.first}, ${verb}` : verb.charAt(0).toUpperCase() + verb.slice(1);
  const comparable = national && side.count >= FEW_TO_COMPARE ? national : null;
  const compare = (mine: number, theirs: number, unit: string) =>
    `, ${Math.abs(mine - theirs) < IN_LINE ? "em linha com a" : mine > theirs ? "acima da" : "abaixo da"} média nacional de ${formatPercent(theirs)}${unit}`;
  const countShare = share(side.directAwards, side.count);
  let direct: string;
  if (side.directAwards === 0) direct = "Nenhum foi por ajuste direto.";
  else if (side.directAwardTotal !== null && side.total > 0) {
    const valueShare = share(side.directAwardTotal, side.total);
    direct = `${formatPercent(valueShare)} do valor contratado foi por ajuste direto (${formatPercent(countShare)} dos contratos)${
      comparable ? compare(valueShare, comparable.totalShare, " do valor") : ""
    }.`;
  } else
    direct = `${formatPercent(countShare)} dos contratos foram por ajuste direto${comparable ? compare(countShare, comparable.countShare, "") : ""}.`;
  return [
    `${opening} ${contracts}, no valor de ${formatEurosDetail(side.total)} sem IVA.`,
    ...(top ? [`O maior ${role === "fornecedor" ? "cliente" : "fornecedor"} é ${top.label} (${formatEurosDetail(top.total)}).`] : []),
    direct,
  ];
}

/** A contract longer than a year: its price per year, approximate (the price spread evenly). */
export function perYear(price: number | null, days: number | null): number | null {
  if (price === null || days === null || days <= 365) return null;
  return price / (days / 365);
}

const listOf = (parties: ContractParty[]) =>
  parties.length <= 1
    ? (parties[0]?.name ?? "")
    : `${parties
        .slice(0, -1)
        .map((party) => party.name)
        .join(", ")} e ${parties.at(-1)!.name}`;

/** Within this many days of whole years, a contract's term reads as the years: 364, 366 and 1096 days are common. */
const YEAR_SLACK = 5;
const DAYS_PER_MONTH = 365 / 12;

/** "1 dia", "30 dias", "cerca de 6 meses", "1 ano", "cerca de 13 meses", "cerca de 1 ano e meio", "3 anos": none for no term. */
export function durationPhrase(days: number | null): string | null {
  if (days === null || days <= 0) return null;
  const years = Math.round(days / 365);
  if (years >= 1 && Math.abs(days - years * 365) <= YEAR_SLACK) return `${years} ${years === 1 ? "ano" : "anos"}`;
  if (days < 60) return `${days} ${days === 1 ? "dia" : "dias"}`;
  const months = Math.round(days / DAYS_PER_MONTH);
  if (months < 12) return `cerca de ${months} meses`;
  if (months === 12) return "cerca de 1 ano";
  if (months >= 17 && months <= 19) return "cerca de 1 ano e meio";
  if (months < 24) return `cerca de ${months} meses`;
  return `cerca de ${Math.max(2, years)} anos`;
}

/** How each procedure reads inside the contract sentence; any other kind reads "através de {label}". */
const PROCEDURE_PHRASES: Partial<Record<ProcedureKind, string>> = {
  direct_award: "por ajuste direto",
  direct_award_simplified: "por ajuste direto simplificado",
  prior_consultation: "por consulta prévia",
  public_tender: "através de concurso público",
  limited_tender: "através de concurso limitado",
  framework_agreement: "ao abrigo de um acordo-quadro",
  excluded: "em contratação excluída",
};

function procedurePhrase({ kind, label }: { kind: string; label: string }): string {
  return PROCEDURE_PHRASES[kind as ProcedureKind] ?? `através de ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

/**
 * "{Comprador} contratou [em consórcio] {fornecedores} para «{objeto}», por {valor} sem IVA, {procedimento}, por {prazo}.":
 * the contract in one plain sentence. What wasn't published is left out; without a buyer or a supplier
 * there's no sentence.
 */
export function contractSentence(contract: ContractDetail): string | null {
  if (contract.entities.length === 0 || contract.suppliers.length === 0) return null;
  const duration = durationPhrase(contract.deadlineDays);
  const consortium = contract.suppliers.length > 1 ? "em consórcio " : "";
  return [
    `${listOf(contract.entities)} contratou ${consortium}${listOf(contract.suppliers)} para «${contract.object}»`,
    contract.price !== null ? `, por ${formatEurosDetail(contract.price)} sem IVA` : "",
    `, ${procedurePhrase(contract.procedure)}`,
    duration ? `, por ${duration}` : "",
    ".",
  ].join("");
}
