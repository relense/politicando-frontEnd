import { describe, expect, it } from "vitest";
import { mapDeputyVotes, mapPartyStanding } from "@/lib/api/mappers";
import { mapPartyVoteSummary, partyVoteSummarySchema } from "@/lib/api/partyVotes";
import { deputyVotesPageSchema, partySchema } from "@/lib/api/schemas";
import { formatSlashDate } from "@/lib/format";
import { headlineMentionsFirst } from "@/lib/parliament";
import { electionListsLabel } from "@/lib/parties";

describe("formatSlashDate: «Dados atualizados a dd/mm/aaaa»", () => {
  it("reads a sync time in Lisbon, and a plain day as itself", () => {
    expect(formatSlashDate("2026-12-09T07:04:11.000Z")).toBe("09/12/2026");
    expect(formatSlashDate("2026-12-31T23:30:00.000Z")).toBe("31/12/2026");
    expect(formatSlashDate("1983-01-15")).toBe("15/01/1983");
    expect(formatSlashDate("ontem")).toBeNull();
    expect(formatSlashDate(null)).toBeNull();
  });
});

describe("asOf: when the data was last synced", () => {
  it("is read on a deputy's votes, and null from an older API", () => {
    const raw = { summary: { favor: 1, against: 0, abstention: 0, absent: 0, unknown: 0, brokeRanks: 0 }, items: [], nextCursor: null };
    expect(mapDeputyVotes(deputyVotesPageSchema.parse({ ...raw, asOf: "2026-12-09T07:04:11.000Z" })).asOf).toBe("2026-12-09T07:04:11.000Z");
    expect(mapDeputyVotes(deputyVotesPageSchema.parse(raw)).asOf).toBeNull();
    expect(mapDeputyVotes(deputyVotesPageSchema.parse({ ...raw, asOf: 7 })).asOf).toBeNull();
  });
});

const ad = {
  id: "legislativas-2025",
  votes: 2008437,
  validPct: 33.15,
  mandates: 91,
  coalition: true,
  byList: [
    { list: "PPD/PSD.CDS-PP", votes: 1950000, validPct: 32.1, mandates: 89, parties: ["psd", "cds-pp"] },
    { list: "PPD/PSD.CDS-PP.PPM", votes: 58437, validPct: 1.05, mandates: 2, parties: ["psd", "cds-pp", "ppm"] },
  ],
};
const psd = (lastElection: unknown, extra = {}) =>
  partySchema.parse({
    slug: "psd",
    acronym: "PSD",
    name: "Partido Social Democrata",
    website: null,
    assemblySeats: 89,
    lastElection,
    ...extra,
  });

describe("a coalition's lists (lastElection.byList)", () => {
  it("keeps each list's result and the sync time on the party's standing", () => {
    const standing = mapPartyStanding(psd(ad, { asOf: "2026-12-09T07:04:11.000Z" }))!;
    expect(standing.validPct).toBe(33.15);
    expect(standing.lists.map((item) => item.list)).toEqual(["PPD/PSD.CDS-PP", "PPD/PSD.CDS-PP.PPM"]);
    expect(standing.asOf).toBe("2026-12-09T07:04:11.000Z");
  });

  it("drops a list it can't read, and has none from an older API", () => {
    const standing = mapPartyStanding(psd({ ...ad, byList: [ad.byList[0], { list: 3 }] }))!;
    expect(standing.lists).toHaveLength(1);
    const { byList: _ignored, ...older } = ad;
    void _ignored;
    expect(mapPartyStanding(psd(older))!.lists).toEqual([]);
    expect(mapPartyStanding(psd(older))!.asOf).toBeNull();
  });

  it("names the AD as the owner worded it, and any other lists by their names", () => {
    expect(electionListsLabel(ad.byList)).toBe("AD (PPD/PSD.CDS-PP + lista dos Açores)");
    expect(electionListsLabel([ad.byList[1]!])).toBe("PPD/PSD.CDS-PP.PPM");
    expect(electionListsLabel([{ list: "A.B" }, { list: "C" }])).toBe("A.B + C");
  });
});

describe("party agreement: what «same» is made of", () => {
  const raw = {
    legislature: "XVII",
    summary: { total: 2025, favor: 1184, against: 282, abstention: 550 },
    agreement: [
      {
        party: { slug: "jpp", acronym: "JPP" },
        compared: 1823,
        same: 1108,
        bothFavor: 900,
        bothAgainst: 120,
        bothAbstained: 88,
        from: "2025-06-10",
        to: "2026-12-05",
        pct: 60.8,
      },
    ],
    agreementDefinition: "Duas bancadas concordam quando votam da mesma forma, incluindo quando ambas se abstêm.",
    asOf: "2026-12-09T07:04:11.000Z",
  };

  it("keeps the breakdown, the dates compared, the definition and the sync time", () => {
    const summary = mapPartyVoteSummary(partyVoteSummarySchema.parse(raw));
    expect(summary.agreement[0]).toMatchObject({
      slug: "jpp",
      pct: 60.8,
      compared: 1823,
      both: { favor: 900, against: 120, abstained: 88 },
      from: "2025-06-10",
      to: "2026-12-05",
    });
    expect(summary.definition).toBe(raw.agreementDefinition);
    expect(summary.asOf).toBe(raw.asOf);
  });

  it("has no breakdown, definition or time from an older API", () => {
    const older = {
      ...raw,
      agreementDefinition: undefined,
      asOf: undefined,
      agreement: [{ party: { slug: "jpp", acronym: "JPP" }, compared: 1823, pct: 60.8 }],
    };
    const summary = mapPartyVoteSummary(partyVoteSummarySchema.parse(older));
    expect(summary.agreement[0]).toMatchObject({ both: null, from: null, to: null });
    expect(summary.definition).toBeNull();
    expect(summary.asOf).toBeNull();
  });
});

describe("a deputy's news: named in the headline first (matchedOn)", () => {
  const article = (id: number, matchedOn: "title" | "excerpt" | null, deputyId = "7") => ({
    id,
    people: [{ kind: "deputy" as const, id: deputyId, name: "Rita Fictícia", matchedOn }],
  });
  it("puts the headline mentions first, keeping the order within each", () => {
    const items = [article(1, "excerpt"), article(2, "title"), article(3, null), article(4, "title"), article(5, "title", "8")];
    expect(headlineMentionsFirst(items, 7).map((item) => item.id)).toEqual([2, 4, 1, 3, 5]);
  });
});
