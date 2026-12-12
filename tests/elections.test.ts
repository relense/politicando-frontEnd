import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ApiError, getElectionResult, getElections, getPartyStandings } from "@/lib/api/client";
import { mapElectionResult } from "@/lib/api/mappers";
import { electionResultSchema } from "@/lib/api/schemas";
import {
  chamberOrder,
  compareLists,
  electionPath,
  formatPoints,
  isPlaceKey,
  linkOrgan,
  listLabel,
  listName,
  majorityNote,
  mergeSameParties,
  resultSentence,
  tidyName,
} from "@/lib/elections";
import { chamberSeats } from "@/lib/hemicycle";
import { sortParties } from "@/lib/parties";
import { standingLabel } from "@/components/PartyOrder";
import type { ElectionList, Party } from "@/lib/types";
import { API, handlers } from "@/mocks/handlers";

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const list = (overrides: Partial<ElectionList>): ElectionList => ({
  list: "X",
  name: "X",
  partySlugs: [],
  coalition: false,
  citizens: false,
  votes: 0,
  pct: null,
  validPct: null,
  mandates: null,
  presidents: null,
  ...overrides,
});

const party = (slug: string, acronym: string, name = acronym): Party => ({ slug, acronym, name, website: null });

describe("elections API", () => {
  it("lists elections and filters by type", async () => {
    expect((await getElections()).length).toBe(22);
    const legislativas = await getElections("legislativas");
    expect(legislativas.every((election) => election.type === "legislativas")).toBe(true);
    expect(legislativas.find((election) => !election.imported)?.id).toBe("legislativas-2019");
    expect(legislativas.find((election) => election.id === "legislativas-1976")?.deepestLevel).toBe("country");
    expect(legislativas[0]!.deepestLevel).toBeNull();
  });

  it("walks down from the country to a municipality, with a breadcrumb", async () => {
    const top = await getElectionResult("legislativas-2025");
    expect(top.lists.reduce((sum, item) => sum + (item.mandates ?? 0), 0)).toBe(230);
    expect(top.lists[0]!.coalition).toBe(true);
    const district = await getElectionResult("legislativas-2025", { place: "LOCAL-010000" });
    expect(district.breadcrumb.map((place) => place.name)).toEqual(["Território nacional"]);
    expect(district.children.map((child) => child.key)).toContain("LOCAL-010100");
    const municipality = await getElectionResult("legislativas-2025", { place: "LOCAL-010100" });
    expect(municipality.children).toEqual([]);
  });

  it("answers 400 for a body the election lacks and 404 for an unknown one", async () => {
    await expect(getElectionResult("legislativas-2025", { organ: "CM" })).rejects.toMatchObject({ status: 400 });
    await expect(getElectionResult("legislativas-1900")).rejects.toBeInstanceOf(ApiError);
  });

  it("drops unsafe source links", () => {
    const raw = electionResultSchema.parse({
      election: { id: "a-2025", type: "legislativas", name: "A", date: "2025-01-01", sourceUrl: "javascript:alert(1)" },
      organ: "AR",
      place: { key: "GLOBAL-990000", name: "Total", level: "global" },
    });
    expect(mapElectionResult(raw)!.election.sourceUrl).toBeNull();
  });

  it("builds addresses, leaving the main body out", () => {
    expect(electionPath("legislativas-2025")).toBe("/eleicoes/legislativas-2025");
    expect(electionPath("autarquicas-2021", "LOCAL-010100", "AM")).toBe("/eleicoes/autarquicas-2021/LOCAL-010100?orgao=AM");
  });

  it("uses our party name only for a list that is exactly that party", () => {
    const parties = [party("ps", "PS", "Partido Socialista"), party("pcp", "PCP", "Partido Comunista Português")];
    expect(listName(list({ list: "PS", name: "PS", partySlugs: ["ps"] }), parties)).toBe("Partido Socialista");
    expect(listName(list({ list: "PCP-PEV", name: "CDU", partySlugs: ["pcp"] }), parties)).toBe("CDU");
  });
});

describe("party standings and order", () => {
  it("labels seats and votes, and coalition partners without their numbers", () => {
    expect(standingLabel({ seats: 89, votes: 2_008_437, validPct: 33.15, coalition: true })).toBe("89 deputados · em coligação");
    expect(standingLabel({ seats: 58, votes: 1_400_000, validPct: 23.8, coalition: false })).toBe("58 deputados · 23,8%");
    expect(standingLabel({ seats: 1, votes: 0, validPct: 0, coalition: false })).toBe("1 deputado");
    expect(standingLabel({ seats: 0, votes: 0, validPct: 0, coalition: false })).toBeNull();
  });

  it("orders by seats, then votes, keeping the rest alphabetical; by name changes nothing", () => {
    const parties = [party("a", "A"), party("b", "B"), party("c", "C"), party("d", "D")];
    const standings = {
      b: { seats: 10, votes: 100, validPct: 1, coalition: false, lists: [], asOf: null },
      c: { seats: 10, votes: 200, validPct: 2, coalition: false, lists: [], asOf: null },
      d: { seats: 0, votes: 50, validPct: 0.5, coalition: false, lists: [], asOf: null },
    };
    expect(sortParties(parties, standings, "votes").map((item) => item.slug)).toEqual(["c", "b", "d", "a"]);
    expect(sortParties(parties, standings, "name").map((item) => item.slug)).toEqual(["a", "b", "c", "d"]);
  });

  it("reads seats and votes from the parties API, and gives up quietly when it fails", async () => {
    const standings = await getPartyStandings();
    expect(standings.psd).toMatchObject({ seats: 89, coalition: true });
    expect(standings.ps!.coalition).toBe(false);
    expect(standings.ps!.votes).toBeGreaterThan(0);
    expect(standings.pctp).toBeUndefined();
    server.use(http.get(`${API}/parties`, () => HttpResponse.json({ error: { code: "x", message: "x" } }, { status: 500 })));
    expect(await getPartyStandings()).toEqual({});
  });
});

describe("comparison with the previous election", () => {
  const item = (list: string, partySlugs: string[], validPct: number | null) => ({ list, partySlugs, validPct });

  it("matches the same list, a coalition under a new name, and lists of nobody's by name", () => {
    const ad = item("PPD/PSD.CDS-PP", ["psd", "cds-pp"], 32.1);
    const ps = item("PS", ["ps"], 22.8);
    const citizens = item("MFI", [], 1.4);
    const changes = compareLists([ad, ps, citizens], [item("PS", ["ps"], 28.0), item("AD", ["cds-pp", "psd"], 28.8), item("MFI", [], 1.0)]);
    expect(changes.get(ad)).toEqual({ previousPct: 28.8, change: 3.3 });
    expect(changes.get(ps)).toEqual({ previousPct: 28.0, change: -5.2 });
    expect(changes.get(citizens)!.change).toBe(0.4);
  });

  it("never compares a coalition with its parties running alone, and matches each earlier list once", () => {
    const ad = item("PPD/PSD.CDS-PP", ["psd", "cds-pp"], 30);
    const adMadeira = item("PPD/PSD.CDS-PP.PPM", ["psd", "cds-pp"], 1);
    const fresh = item("NOVO", [], 2);
    const changes = compareLists(
      [ad, adMadeira, fresh],
      [item("PPD/PSD", ["psd"], 27), item("CDS-PP", ["cds-pp"], 1.5), item("PPD/PSD.CDS-PP", ["psd", "cds-pp"], 29)],
    );
    expect(changes.get(ad)!.change).toBe(1);
    expect(changes.get(adMadeira)).toEqual({ previousPct: null, change: null });
    expect(changes.get(fresh)!.change).toBeNull();
  });

  it("adds up the same parties' lists before comparing, and ignores a small partner leaving (AD 2024 to 2025)", () => {
    const ad = item("PPD/PSD.CDS-PP", ["psd", "cds-pp"], 32.5);
    const changes = compareLists(
      [ad],
      // 2024: AD with PPM on the mainland, and PSD with CDS-PP alone in Madeira, under the 2025 ballot name.
      [item("PPD/PSD.CDS-PP.PPM", ["psd", "cds-pp", "ppm"], 29.3), item("PPD/PSD.CDS-PP", ["psd", "cds-pp"], 0.8)],
    );
    expect(changes.get(ad)).toEqual({ previousPct: 30.1, change: 2.4 });
  });

  it("writes points with a sign", () => {
    expect(formatPoints(2.3)).toBe("+2,3 pp");
    expect(formatPoints(-0.4)).toBe("−0,4 pp");
    expect(formatPoints(0)).toBe("0,0 pp");
  });
});

describe("election wording and chamber", () => {
  const parties = [party("ps", "PS", "Partido Socialista"), party("chega", "CH", "CHEGA"), party("psd", "PSD"), party("cds-pp", "CDS-PP")];
  const ad = list({
    list: "PPD/PSD.CDS-PP",
    name: "AD - COLIGAÇÃO PSD/CDS",
    partySlugs: ["psd", "cds-pp"],
    coalition: true,
    votes: 1000,
    validPct: 32.5,
    mandates: 88,
  });
  const adMadeira = list({
    list: "PPD/PSD.CDS-PP.PPM",
    name: "PSD/CDS/PPM",
    partySlugs: ["cds-pp", "psd"],
    coalition: true,
    votes: 50,
    validPct: 1,
    mandates: 3,
  });
  const ch = list({ list: "CH", name: "CHEGA", partySlugs: ["chega"], votes: 900, validPct: 23.7, mandates: 60 });
  const ps = list({ list: "PS", name: "Partido Socialista", partySlugs: ["ps"], votes: 950, validPct: 23.8, mandates: 58 });

  it("tidies names written in capitals, keeping acronyms", () => {
    expect(tidyName("AD - COLIGAÇÃO PSD/CDS")).toBe("AD - Coligação PSD/CDS");
    expect(tidyName("PARTIDO DA TERRA")).toBe("Partido da Terra");
    expect(tidyName("Partido Socialista")).toBe("Partido Socialista");
    expect(listName(ch, parties)).toBe("Chega");
  });

  it("gives short labels for chips", () => {
    expect(listLabel(ad, parties)).toBe("AD");
    expect(listLabel(ps, parties)).toBe("PS");
    expect(listLabel(list({ list: "PCP-PEV", name: "CDU - Coligação Democrática Unitária", partySlugs: ["pcp"] }), parties)).toBe("CDU");
  });

  it("counts AD's two lists as one in the chamber, and orders lists left to right", () => {
    const merged = mergeSameParties([ad, ps, ch, adMadeira]);
    expect(merged.find((item) => item.partySlugs.includes("psd"))).toMatchObject({
      mandates: 91,
      votes: 1050,
      name: "AD - COLIGAÇÃO PSD/CDS",
    });
    expect(chamberOrder(merged).map((item) => item.list)).toEqual(["PS", "PPD/PSD.CDS-PP", "CH"]);
  });

  it("says who won in one sentence", () => {
    const format = (value: number | null) => (value === null ? null : `${String(value).replace(".", ",")}%`);
    expect(resultSentence([ad, ps, ch], parties, 230, format)).toBe(
      "AD - Coligação PSD/CDS venceu com 32,5% dos votos e 88 mandatos, sem maioria absoluta. Seguiram-se Chega (60 mandatos) e Partido Socialista (58).",
    );
    expect(resultSentence([ps, ch], parties, null, format)).toBe(
      "Partido Socialista foi a lista mais votada, com 23,8% dos votos. Seguiu-se Chega (23,7%).",
    );
    expect(majorityNote(120, 230)).toBe("120 de 230 mandatos · maioria absoluta");
    expect(majorityNote(77, 230)).toBe("77 de 230 mandatos · faltaram 39 para a maioria");
    expect(majorityNote(28, 57)).toBe("28 de 57 mandatos · faltou 1 para a maioria");
    expect(majorityNote(28, 57, false)).toBe("28 de 57 mandatos · falta 1 para a maioria");
  });

  it("draws a chamber of any size with every seat once", () => {
    for (const total of [16, 21, 230]) {
      const { seats, width, height } = chamberSeats(total);
      expect(seats).toHaveLength(total);
      expect(seats.every((seat) => seat.x > 0 && seat.x < width && seat.y > 0 && seat.y <= height)).toBe(true);
    }
    const { seats } = chamberSeats(230);
    // Left to right: the first seats are on the left half, the last on the right.
    expect(seats[0]!.x).toBeLessThan(seats.at(-1)!.x);
  });
});

describe("links to a place's results", () => {
  it("name the body when it isn't the election's main one: a parish has only the assembleia de freguesia", () => {
    // docs/elections-api.md: autárquicas go to parishes only for AF; without it the API answers 404 there.
    expect(linkOrgan("AF")).toBe("AF");
    expect(linkOrgan("AM")).toBe("AM");
    expect(linkOrgan("CM")).toBeNull();
    expect(linkOrgan("AR")).toBeNull();
    expect(electionPath("autarquicas-2025", "LOCAL-151210", linkOrgan("AF"))).toBe("/eleicoes/autarquicas-2025/LOCAL-151210?orgao=AF");
  });

  it("accept every place key the API uses, the parishes restored in 2025 included", () => {
    for (const key of ["GLOBAL-990000", "LOCAL-500000", "FOREIGN-600000", "LOCAL-151210", "AUTARQUICAS2025-1234"])
      expect(isPlaceKey(key)).toBe(true);
    for (const key of ["LOCAL-15121", "local-151210", "AUTARQUICAS2025-", "../x", "LOCAL-151210x"]) expect(isPlaceKey(key)).toBe(false);
  });
});
