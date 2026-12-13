import { z } from "zod";
import type { Initiative } from "@/lib/types";
import { cached, request } from "./client";
import { mapInitiative } from "./mappers";
import { asOfSchema, initiativeSchema, readable } from "./schemas";

/** How a party's group voted in this legislature: totals and how often it voted with each other party. */
const optionalCount = z.number().nullish().catch(null);
const optionalDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullish()
  .catch(null);

export const partyVoteSummarySchema = z.object({
  legislature: z.string().nullish(),
  summary: z.object({
    total: z.number(),
    favor: z.number(),
    against: z.number(),
    abstention: z.number(),
    absent: z.number().nullish(),
    split: z.number().nullish(),
  }),
  agreement: z.array(
    z.object({
      party: z.object({ slug: z.string(), acronym: z.string() }),
      compared: z.number(),
      pct: z.number().nullable(),
      // What «same» is made of: both for, both against, both abstaining (which counts as agreeing).
      bothFavor: optionalCount,
      bothAgainst: optionalCount,
      bothAbstained: optionalCount,
      /** The first and last vote compared. */
      from: optionalDay,
      to: optionalDay,
    }),
  ),
  /** The method in one Portuguese paragraph, shown under the chart. */
  agreementDefinition: z.string().nullish().catch(null),
  asOf: asOfSchema,
});

export type ApiPartyVoteSummaryInput = z.input<typeof partyVoteSummarySchema> & { items?: unknown[]; total?: number };

export type PartyVoteSummary = {
  legislature: string | null;
  total: number;
  favor: number;
  against: number;
  abstention: number;
  /** Votes where part of the group voted otherwise. */
  split: number;
  /** Other parties with seats, most aligned first; only those with something to compare. */
  agreement: PartyAgreement[];
  /** How agreement is counted, from the API; null when it doesn't say. */
  definition: string | null;
  /** The last parliament sync (ISO time); null when the API doesn't say. */
  asOf: string | null;
};

export type PartyAgreement = {
  slug: string;
  acronym: string;
  pct: number;
  /** Votes compared, between `from` and `to` ("YYYY-MM-DD", null when the API doesn't say). */
  compared: number;
  from: string | null;
  to: string | null;
  /** The agreeing votes by kind; null from an older API. */
  both: { favor: number; against: number; abstained: number } | null;
};

export function mapPartyVoteSummary(raw: z.infer<typeof partyVoteSummarySchema>): PartyVoteSummary {
  return {
    legislature: raw.legislature ?? null,
    total: raw.summary.total,
    favor: raw.summary.favor,
    against: raw.summary.against,
    abstention: raw.summary.abstention,
    split: raw.summary.split ?? 0,
    agreement: raw.agreement
      .filter((item): item is typeof item & { pct: number } => item.pct !== null && item.compared > 0)
      .map((item) => ({
        slug: item.party.slug,
        acronym: item.party.acronym,
        pct: item.pct,
        compared: item.compared,
        from: item.from ?? null,
        to: item.to ?? null,
        both:
          item.bothFavor != null && item.bothAgainst != null && item.bothAbstained != null
            ? { favor: item.bothFavor, against: item.bothAgainst, abstained: item.bothAbstained }
            : null,
      }))
      .sort((a, b) => b.pct - a.pct),
    definition: raw.agreementDefinition?.trim() || null,
    asOf: raw.asOf ?? null,
  };
}

/** Null when the party has no votes recorded (or the API can't say), so the block is left out. */
export async function getPartyVoteSummary(slug: string): Promise<PartyVoteSummary | null> {
  try {
    const summary = mapPartyVoteSummary(
      await request(`/parties/${encodeURIComponent(slug)}/votes?limit=1`, partyVoteSummarySchema, cached),
    );
    return summary.total > 0 ? summary : null;
  } catch {
    return null;
  }
}

export type PartyVotePosition = "favor" | "against" | "abstention";
/** What the list can be filtered by: a position, or the votes where the group split. */
export type PartyVoteFilter = PartyVotePosition | "split";

export type PartyVote = {
  initiative: Initiative;
  vote: { id: string; date: string | null; phase: string | null; result: string | null; unanimous: boolean };
  /** What the group as a whole did; null when it isn't in the record. */
  position: PartyVotePosition | null;
  /** Part of the group voted otherwise. */
  split: boolean;
  basis: "group" | "unanimous" | "absent" | "unknown";
};

const listSchema = z.object({
  items: readable(
    z.object({
      initiative: initiativeSchema,
      vote: z.object({
        id: z.union([z.string(), z.number()]).transform(String),
        date: z.string().nullish(),
        phase: z.string().nullish(),
        result: z.string().nullish(),
        unanimous: z.boolean().nullish(),
      }),
      position: z.enum(["favor", "against", "abstention"]).nullish().catch(null),
      split: z.boolean().nullish(),
      basis: z.enum(["group", "unanimous", "absent", "unknown"]).catch("unknown"),
    }),
  ),
  total: z.number(),
});

/** One page of the party's votes, newest first; the API pages by number and says how many match. */
export type PartyVotesPage = { votes: PartyVote[]; total: number; page: number; pages: number };

export async function getPartyVotes(
  slug: string,
  { filter, page = 1, limit = 20 }: { filter?: PartyVoteFilter | null; page?: number; limit?: number } = {},
): Promise<PartyVotesPage> {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (filter) query.set("position", filter);
  // The same for everyone: kept like the summary (the browser ignores `next`).
  const raw = await request(`/parties/${encodeURIComponent(slug)}/votes?${query}`, listSchema, cached);
  return {
    votes: raw.items.map((item) => ({
      initiative: mapInitiative(item.initiative),
      vote: {
        id: item.vote.id,
        date: item.vote.date ?? null,
        phase: item.vote.phase ?? null,
        result: item.vote.result ?? null,
        unanimous: item.vote.unanimous ?? false,
      },
      position: item.position ?? null,
      split: item.split ?? false,
      basis: item.basis,
    })),
    total: raw.total,
    page,
    pages: Math.max(1, Math.ceil(raw.total / limit)),
  };
}
