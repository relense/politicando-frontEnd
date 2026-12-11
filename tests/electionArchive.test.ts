import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { getElectionResult, getElections } from "@/lib/api/client";
import { mapElections } from "@/lib/api/mappers";
import { electionsSchema } from "@/lib/api/schemas";
import { bindingNote, electionSeries, electionSource, isTopPlace, ORGAN_LABELS, referendumSentence, turnoutGroups, typeLabel } from "@/lib/elections";
import type { ElectionType } from "@/lib/types";
import { handlers } from "@/mocks/handlers";

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const item = (id: string, type: string, extra: Record<string, unknown> = {}) => ({
  id,
  type,
  name: id,
  date: "2007-02-11",
  organs: ["RN"],
  ...extra,
});

describe("the archive in GET /elections (docs/elections-api.md, «The archive»)", () => {
  it("keeps regionais and referendums, and drops a type it doesn't know instead of failing the whole list", () => {
    const parsed = electionsSchema.parse({
      items: [item("referendo-2007-ivg", "referendo"), item("regionais-acores-2024", "regionais"), item("futuro-2030", "futuro")],
      upcoming: [],
    });
    expect(mapElections(parsed).map((election) => election.id)).toEqual(["referendo-2007-ivg", "regionais-acores-2024"]);
  });

  it("reads the podium, winner first, and a referendum's questions by organ", () => {
    const sim = { list: "Sim", name: "Sim", partySlugs: [], votes: 2231529, validPct: 59.25 };
    const nao = { list: "Não", name: "Não", partySlugs: [], votes: 1534669, validPct: 40.75 };
    const [election] = mapElections(
      electionsSchema.parse({
        items: [item("referendo-2007-ivg", "referendo", { podium: [sim, nao], questions: { RN: "Concorda com a pergunta?" } })],
        upcoming: [],
      }),
    );
    expect(election!.podium.map((entry) => entry.list)).toEqual(["Sim", "Não"]);
    expect(election!.questions).toEqual({ RN: "Concorda com a pergunta?" });
  });

  it("has no podium and no questions when an older API doesn't send them", () => {
    const [election] = mapElections(electionsSchema.parse({ items: [item("legislativas-2025", "legislativas")], upcoming: [] }));
    expect(election!.podium).toEqual([]);
    expect(election!.questions).toBeNull();
  });

  it("answers 404 for a result of a type it doesn't know", async () => {
    const { http, HttpResponse } = await import("msw");
    const { API } = await import("@/mocks/handlers");
    server.use(
      http.get(`${API}/elections/:id`, () =>
        HttpResponse.json({
          election: item("futuro-2030", "futuro"),
          organ: "RN",
          place: { key: "GLOBAL-990000", name: "Total", level: "global" },
        }),
      ),
    );
    await expect(getElectionResult("futuro-2030")).rejects.toMatchObject({ status: 404 });
  });
});

describe("names for the new kinds and bodies", () => {
  it("labels regionais and referendums, and their bodies", () => {
    expect(typeLabel("regionais")).toBe("Regionais");
    expect(typeLabel("referendo")).toBe("Referendos");
    expect(ORGAN_LABELS.ALRAA).toBe("Assembleia Legislativa dos Açores");
    expect(ORGAN_LABELS.ALRAM).toBe("Assembleia Legislativa da Madeira");
    expect(ORGAN_LABELS.RN).toBe("Pergunta geral");
    expect(ORGAN_LABELS.RN2).toBe("Pergunta sobre a região");
  });
});

describe("which elections follow one another (previous and next)", () => {
  it("is the type, except a region's own regionais and a referendum on the same subject", () => {
    expect(electionSeries("legislativas-2025", "legislativas")).toBe("legislativas");
    expect(electionSeries("presidenciais-1986-2a-volta", "presidenciais")).toBe("presidenciais");
    expect(electionSeries("regionais-acores-2024", "regionais")).toBe("regionais-acores");
    expect(electionSeries("regionais-madeira-2000", "regionais")).toBe("regionais-madeira");
    expect(electionSeries("referendo-2007-ivg", "referendo")).toBe("referendo-ivg");
    expect(electionSeries("referendo-1998-regionalizacao", "referendo")).toBe("referendo-regionalizacao");
  });
});

describe("the top of an election's results", () => {
  it("is the country, or the region in regionais", () => {
    expect(isTopPlace({ key: "GLOBAL-990000", level: "global" }, "legislativas")).toBe(true);
    expect(isTopPlace({ key: "LOCAL-300000", level: "district" }, "regionais")).toBe(true);
    expect(isTopPlace({ key: "LOCAL-400000", level: "district" }, "regionais")).toBe(true);
    expect(isTopPlace({ key: "LOCAL-300000", level: "district" }, "legislativas")).toBe(false);
    expect(isTopPlace({ key: "LOCAL-310300", level: "municipality" }, "regionais")).toBe(false);
  });
});

describe("referendums", () => {
  it("say a turnout of 50% or less made it not binding, from the turnout itself", () => {
    expect(bindingNote(43.57)).toBe("Não vinculativo");
    expect(bindingNote(50)).toBe("Não vinculativo");
    expect(bindingNote(50.1)).toBeNull();
    expect(bindingNote(null)).toBeNull();
  });

  it("say which answer won, by share of valid votes", () => {
    const answer = (list: string, validPct: number) => ({
      list,
      name: list,
      partySlugs: [],
      coalition: false,
      citizens: false,
      votes: 0,
      pct: null,
      validPct,
      mandates: null,
      presidents: null,
    });
    const percent = (value: number | null) => (value === null ? null : `${String(value).replace(".", ",")}%`);
    expect(referendumSentence([answer("Sim", 59.25), answer("Não", 40.75)], percent)).toBe("Ganhou o Sim, com 59,25% dos votos válidos.");
    expect(referendumSentence([answer("Não", 50.91), answer("Sim", 49.09)], percent)).toBe("Ganhou o Não, com 50,91% dos votos válidos.");
    expect(referendumSentence([], percent)).toBeNull();
  });
});

describe("the archive in the mock API", () => {
  it("serves regionais from the region, with the assembly's size, and referendums with their questions", async () => {
    const madeira = await getElectionResult("regionais-madeira-2000");
    expect(madeira.place.key).toBe("LOCAL-300000");
    expect(madeira.turnout?.totalMandates).toBe(61);
    expect(madeira.children.map((child) => child.dicofre)).toContain("3103");
    const referendum = await getElectionResult("referendo-1998-regionalizacao", { organ: "RN2" });
    expect(referendum.election.questions?.RN2).toMatch(/\?$/);
    expect(referendum.lists.map((entry) => entry.list).sort()).toEqual(["Não", "Sim"]);
    const regionais = await getElections("regionais");
    expect(regionais.every((election) => election.podium.length === 3)).toBe(true);
  });
});

describe("where the figures come from", () => {
  it("names the CNE's official map for the archive, and the MAI's results otherwise", () => {
    expect(electionSource("https://www.cne.pt/sites/default/files/dl/resultados_rn_1_2007.pdf")).toEqual({
      name: "Comissão Nacional de Eleições",
      link: "mapa oficial",
    });
    expect(electionSource("https://www.eleicoes.mai.gov.pt/legislativas2025/")).toEqual({
      name: "Ministério da Administração Interna",
      link: "resultados oficiais",
    });
    expect(electionSource(null).name).toBe("Ministério da Administração Interna");
  });
});

describe("turnout over time", () => {
  it("keeps each region's regionais apart, and every other kind together", () => {
    const at = (id: string, type: ElectionType) => ({ id, type });
    const groups = turnoutGroups([
      at("regionais-acores-2024", "regionais"),
      at("regionais-madeira-2023", "regionais"),
      at("regionais-acores-2020", "regionais"),
      at("referendo-2007-ivg", "referendo"),
      at("referendo-1998-regionalizacao", "referendo"),
    ]);
    expect(groups.map((group) => [group.label, group.elections.map((item) => item.id)])).toEqual([
      ["Regionais dos Açores", ["regionais-acores-2024", "regionais-acores-2020"]],
      ["Regionais da Madeira", ["regionais-madeira-2023"]],
      ["Referendos", ["referendo-2007-ivg", "referendo-1998-regionalizacao"]],
    ]);
  });
});
