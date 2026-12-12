import { describe, expect, it } from "vitest";
import { deputyVotesPageSchema, initiativePageSchema, partySchema } from "@/lib/api/schemas";
import { mapParty, mapPartyStanding } from "@/lib/api/mappers";
import { standingLabel } from "@/components/PartyOrder";
import { formatTenure } from "@/lib/format";
import { ageOn } from "@/lib/parliament";

const initiative = (id: number, status: string) => ({ id, type: "PJL", title: `Projeto ${id}`, status, authors: {} });

describe("a list with one item the site can't read", () => {
  it("keeps the others: an initiative with a status the site doesn't know yet is left out", () => {
    const page = initiativePageSchema.parse({ items: [initiative(1, "approved"), initiative(2, "lapsed")], nextCursor: null });
    expect(page.items.map((item) => item.id)).toEqual([1]);
  });

  it("the same for a deputy's votes with a new basis", () => {
    const vote = (basis: string) => ({
      initiative: initiative(1, "approved"),
      vote: { id: "v", result: "Aprovado" },
      position: "favor",
      basis,
    });
    const parsed = deputyVotesPageSchema.safeParse({
      totals: {},
      asOf: null,
      items: [vote("named"), vote("proxy")],
      nextCursor: null,
    });
    if (parsed.success) expect(parsed.data.items).toHaveLength(1);
    else expect(parsed.error.issues.every((issue) => issue.path[0] !== "items")).toBe(true);
  });
});

describe("a party the API describes only in part", () => {
  it("still reads, with an unknown share kept unknown (never «0%»)", () => {
    const party = partySchema.parse({
      slug: "x",
      acronym: "X",
      name: "Partido X",
      assemblySeats: 2,
      lastElection: { id: "e", votes: 1000 },
    });
    expect(mapParty(party).website).toBeNull();
    expect(mapPartyStanding(party)!.validPct).toBeNull();
    expect(standingLabel(mapPartyStanding(party)!)).toBe("2 deputados");
  });
});

describe("today is Lisbon's today", () => {
  // 23:30 UTC on 14 June is already 00:30 on the 15th in Lisbon (summer time).
  const justAfterMidnight = new Date("2026-06-14T23:30:00Z");

  it("an age turns on the birthday in Lisbon, whatever the server's clock zone", () => {
    expect(ageOn("1978-06-15", justAfterMidnight)).toBe(48);
  });

  it("a tenure counts Lisbon's day", () => {
    expect(formatTenure("2026-05-15", justAfterMidnight)).toBe("1 mês");
  });
});
