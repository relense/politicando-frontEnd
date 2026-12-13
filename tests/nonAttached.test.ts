import { describe, expect, it } from "vitest";
import { mapParliament, mapPartyOverview } from "@/lib/api/mappers";
import { parliamentSchema, partySchema } from "@/lib/api/schemas";
import { NON_ATTACHED, partyColor } from "@/lib/parliament";

const seat = (number: number, group: string, party: string | null) => ({ number, group, party, x: 0.5, y: 0.3, deputyId: number });
const deputy = (id: number, group: string, party: string | null) => ({
  id,
  name: `Deputado Fictício ${id}`,
  group,
  party,
  constituency: "Lisboa",
  seat: id,
  seatEstimated: true,
  positions: [],
  parliamentRole: null,
  photoUrl: null,
});
const chega = { slug: "chega", acronym: "CH", name: "Chega" };

describe("deputies outside any group (não inscritos)", () => {
  // As parliament-api.md sends them since backend PR #84: their seat and group have party null.
  const parliament = mapParliament(
    parliamentSchema.parse({
      legislature: "XVII",
      updatedAt: null,
      seatMap: { source: "x", width: 1, height: 0.6, seats: [seat(1, "CH", "chega"), seat(2, "Ninsc", null)] },
      groups: [
        { group: "CH", party: chega, seats: 1 },
        { group: "Ninsc", party: null, seats: 1 },
      ],
      deputies: [deputy(1, "CH", "chega"), deputy(2, "Ninsc", null)],
    }),
  );

  it("are read, not refused: a seat and a group of their own, coloured as «Não inscrito», not as the block's party", () => {
    expect(parliament.seatMap.seats.map((item) => item.partySlug)).toEqual(["chega", NON_ATTACHED.slug]);
    expect(parliament.groups.at(-1)).toEqual({ group: "Ninsc", party: NON_ATTACHED, seats: 1 });
    expect(partyColor(NON_ATTACHED.slug)).not.toBe(partyColor("chega"));
    // The deputy stays without a party: no party page to link to.
    expect(parliament.deputies.find((item) => item.id === 2)!.partySlug).toBeNull();
  });
});

describe("a party leader's check (backend PR #84)", () => {
  const party = (leader: unknown) =>
    mapPartyOverview(partySchema.parse({ slug: "pan", acronym: "PAN", name: "Pessoas-Animais-Natureza", assemblySeats: 1, leader }));
  const base = { name: "Ana Fictícia", title: "Porta-voz", deputyId: null, governmentMemberId: null, since: null };

  it("keeps when and how the leadership was last confirmed, and where", () => {
    const leader = party({ ...base, verifiedAt: "2026-12-01", verifiedHow: "site", verifiedSource: "https://pan.example/direcao" }).leader!;
    expect(leader.verified).toEqual({ at: "2026-12-01", how: "site", source: "https://pan.example/direcao" });
    expect(party({ ...base, verifiedAt: "2026-12-10", verifiedHow: "list", verifiedSource: null }).leader!.verified).toEqual({
      at: "2026-12-10",
      how: "list",
      source: null,
    });
  });

  it("keeps a dispute over who leads, with its source; never a link that isn't http(s)", () => {
    const leader = party({ ...base, disputed: { note: "A eleição da direção foi anulada.", source: "javascript:alert(1)" } }).leader!;
    expect(leader.disputed).toEqual({ note: "A eleição da direção foi anulada.", source: null });
  });

  it("an older API, or a value it can't read, leaves both out", () => {
    expect(party(base).leader).toMatchObject({ verified: null, disputed: null });
    expect(party({ ...base, verifiedAt: "ontem", verifiedHow: "outro", disputed: "sim" }).leader).toMatchObject({
      verified: null,
      disputed: null,
    });
  });
});
