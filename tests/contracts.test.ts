import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  byCompetition,
  competitionOf,
  directAwardTotals,
  formatEurosShort,
  getContract,
  getContractParty,
  getContracts,
  getContractStats,
  mapContractDetail,
  mapContractSummary,
  contractSentence,
  getSimilarContracts,
  partySummary,
  perYear,
  procedureFilter,
  share,
  type ContractSide,
} from "@/lib/api/contracts";
import { cpvCategories, mostValue } from "@/lib/cpvCategories";
import { API, handlers } from "@/mocks/handlers";

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const raw = {
  id: "1",
  object: "Refeições escolares",
  procedure: { kind: "direct_award", label: "Ajuste direto", published: "Ajuste Direto Regime Geral" },
  contractTypes: ["Aquisição de serviços"],
  price: 1000,
  publishedAt: "2026-10-26",
  signedAt: "2026-09-11",
  entities: [{ nif: "600000001", name: "Município de Vale Formoso" }],
  suppliers: [{ nif: "", name: "Joana Exemplo" }],
  places: ["Portugal, Aveiro, Águeda"],
  baseUrl: "javascript:alert(1)",
};

describe("contract mappers", () => {
  it("drops missing NIFs and unsafe links", () => {
    const contract = mapContractSummary(raw);
    expect(contract.suppliers).toEqual([{ nif: null, name: "Joana Exemplo" }]);
    expect(contract.entities[0]!.nif).toBe("600000001");
    expect(contract.baseUrl).toBeNull();
  });

  it("keeps a description only when it adds to the object, and only local places", () => {
    const detail = mapContractDetail({
      ...raw,
      description: "Refeições escolares ",
      municipalities: [
        { key: "LOCAL-010100", name: "Águeda" },
        { key: "GLOBAL-000000", name: "Portugal" },
      ],
      status: "  ",
      documentsUrl: "https://example.org/docs",
    });
    expect(detail.description).toBeNull();
    expect(detail.municipalities).toEqual([{ key: "LOCAL-010100", name: "Águeda" }]);
    expect(detail.status).toBeNull();
    expect(detail.centralized).toBe(false);
    expect(detail.documentsUrl).toBe("https://example.org/docs");
  });
});

describe("contract helpers", () => {
  const procedures = [
    { kind: "direct_award", label: "", plain: null, count: 60, total: 300 },
    { kind: "direct_award_simplified", label: "", plain: null, count: 20, total: 0 },
    { kind: "public_tender", label: "", plain: null, count: 15, total: 600 },
    { kind: "framework_agreement", label: "", plain: null, count: 5, total: 100 },
  ];

  it("adds up the ajustes diretos and their shares", () => {
    expect(directAwardTotals(procedures)).toEqual({ count: 80, total: 300, allCount: 100, allTotal: 1000, countShare: 80, totalShare: 30 });
    expect(directAwardTotals([]).totalShare).toBe(0);
  });

  it("groups procedures by competition", () => {
    expect(competitionOf("prior_consultation")).toBe("limited");
    expect(competitionOf("limited_tender")).toBe("open");
    expect(byCompetition(procedures)).toEqual({
      open: { count: 15, total: 600 },
      limited: { count: 80, total: 300 },
      other: { count: 5, total: 100 },
    });
  });

  it("formats euros short and shares", () => {
    expect(formatEurosShort(8_656_789_899)).toBe("8,7 mil milhões €");
    expect(formatEurosShort(12_340_000)).toBe("12,3 milhões €");
    expect(formatEurosShort(230_349.4).replace(/\s/g, " ")).toBe("230 349 €");
    expect(share(1, 0)).toBe(0);
    expect(share(1, 4)).toBe(25);
  });

  it("reads the procedure filter from the address", () => {
    expect(procedureFilter(undefined)).toEqual({ value: "direct_award", procedure: "direct_award" });
    expect(procedureFilter("todos")).toEqual({ value: "todos", procedure: undefined });
    expect(procedureFilter("public_tender").procedure).toBe("public_tender");
    expect(procedureFilter("<script>").procedure).toBe("direct_award");
  });
});

describe("contracts client", () => {
  it("pages through contracts by cursor", async () => {
    const ids: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await getContracts({ cursor, limit: 7 });
      ids.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(new Set(ids).size).toBe(30);
  });

  it("filters by place and reads stats, contracts and parties", async () => {
    const page = await getContracts({ place: "LOCAL-111100" });
    expect(page.items.every((item) => item.places[0]!.includes("Sintra"))).toBe(true);
    const stats = await getContractStats("year");
    expect(stats.items.map((item) => item.key)).toEqual(["2025", "2026"]);
    const contract = await getContract(page.items[0]!.id);
    expect(contract.municipalities[0]!.name).toBe("Sintra");
    const party = await getContractParty("600000001");
    expect(party.asEntity.count).toBeGreaterThan(0);
  });

  it("rejects a malformed answer", async () => {
    server.use(http.get(`${API}/contracts`, () => HttpResponse.json({ items: [{ id: 1 }] })));
    await expect(getContracts()).rejects.toThrow(/Unexpected response/);
  });
});

describe("an entity's figures (GET /contracts/parties/:nif)", () => {
  it("reads the direct awards' value, the breakdowns, consortia and whether it's a person", async () => {
    const party = await getContractParty("600000001");
    expect(party.person).toBe(false);
    expect(party.asEntity.directAwardTotal).toEqual(expect.any(Number));
    expect(party.asEntity.byProcedure[0]).toMatchObject({ kind: expect.any(String), label: expect.any(String) });
    expect(party.asEntity.byCpv.length).toBeGreaterThan(0);
    expect(party.asEntity.consortium).toEqual({ count: expect.any(Number), total: expect.any(Number) });
  });

  it("an older API without them still gives a page: no value, empty breakdowns, not a person", async () => {
    const side = { count: 2, total: 10, directAwards: 1, counterparts: [] };
    server.use(
      http.get(`${API}/contracts/parties/:nif`, () =>
        HttpResponse.json({ nif: "600000001", name: "Município", asEntity: side, asSupplier: { ...side, count: 0 }, latest: [] }),
      ),
    );
    const party = await getContractParty("600000001");
    expect(party.person).toBe(false);
    expect(party.asEntity).toMatchObject({ directAwardTotal: null, byProcedure: [], byYear: [], byCpv: [], consortium: null });
  });
});

describe("an entity's summary, in plain words", () => {
  const side = (over: Partial<ContractSide> = {}): ContractSide => ({
    count: 391,
    total: 92_000_000,
    directAwards: 76,
    directAwardTotal: 4_100_000,
    byProcedure: [],
    byYear: [],
    byCpv: [],
    consortium: null,
    counterparts: [{ key: "600000101", label: "Autoridade Tributária e Aduaneira", count: 40, total: 14_700_000 }],
    ...over,
  });

  it("a supplier: what it won, its biggest client, and how much came by direct award, with no judgement", () => {
    expect(partySummary(side(), "fornecedor")).toEqual([
      "Ganhou 391 contratos públicos, no valor de 92 milhões € sem IVA.",
      "O maior cliente é Autoridade Tributária e Aduaneira (14,7 milhões €).",
      "19,4% dos contratos foram por ajuste direto.",
    ]);
  });

  it("compares the direct awards with the national average, only as above or below", () => {
    expect(partySummary(side(), "fornecedor", 45.6)[2]).toBe(
      "19,4% dos contratos foram por ajuste direto, abaixo da média nacional de 45,6%.",
    );
    expect(partySummary(side({ directAwards: 300 }), "fornecedor", 45.6)[2]).toBe(
      "76,7% dos contratos foram por ajuste direto, acima da média nacional de 45,6%.",
    );
    // The same once rounded: neither above nor below.
    expect(partySummary(side(), "fornecedor", 19.44)[2]).toBe(
      "19,4% dos contratos foram por ajuste direto, em linha com a média nacional de 19,4%.",
    );
  });

  it("a buyer: what it awarded and its biggest supplier; one contract and no partner read right", () => {
    expect(partySummary(side({ count: 1, total: 900, directAwards: 0, counterparts: [] }), "comprador")).toEqual([
      "Celebrou 1 contrato público, no valor de 900\u00a0€ sem IVA.",
      "Nenhum foi por ajuste direto.",
    ]);
    expect(partySummary(side(), "comprador")[1]).toBe("O maior fornecedor é Autoridade Tributária e Aduaneira (14,7 milhões €).");
  });
});

describe("what an entity sold or bought, in a few plain categories (lib/cpvCategories.ts)", () => {
  it("maps CPV divisions to the categories, everything else to Outros, no CPV to Sem classificação", () => {
    expect(
      cpvCategories([
        { division: "48", count: 3, total: 700 },
        { division: "72", count: 1, total: 100 },
        { division: "30", count: 1, total: 50 },
        { division: "32", count: 1, total: 50 },
        { division: "99", count: 2, total: 60 },
        { division: null, count: 1, total: 40 },
      ]),
    ).toEqual([
      { label: "Software e licenças", count: 3, total: 700 },
      { label: "Serviços informáticos", count: 1, total: 100 },
      { label: "Equipamento informático e telecomunicações", count: 2, total: 100 },
      { label: "Outros", count: 2, total: 60 },
      { label: "Sem classificação", count: 1, total: 40 },
    ]);
  });

  it("says where most of the value went only when it is most of it", () => {
    expect(
      mostValue([
        { label: "Software e licenças", count: 3, total: 700 },
        { label: "Outros", count: 1, total: 300 },
      ]),
    ).toBe("A maior parte do valor (70%) foi para Software e licenças.");
    expect(
      mostValue([
        { label: "Software e licenças", count: 3, total: 500 },
        { label: "Outros", count: 1, total: 500 },
      ]),
    ).toBeNull();
    // "Outros" or no classification is no category to name.
    expect(
      mostValue([
        { label: "Outros", count: 3, total: 900 },
        { label: "Software e licenças", count: 1, total: 100 },
      ]),
    ).toBeNull();
  });
});

describe("a contract in plain words (the contract page)", () => {
  const contract = mapContractDetail({
    ...raw,
    suppliers: [{ nif: "500000011", name: "Refeições Quentes do Norte, Lda" }],
    price: 6_600_000,
    deadlineDays: 1095,
    municipalities: [],
  });

  it("who hired whom, for what, for how much, how, and for how long", () => {
    expect(contractSentence(contract)).toBe(
      "Município de Vale Formoso contratou Refeições Quentes do Norte, Lda para «Refeições escolares», por 6,6 milhões € sem IVA, através de ajuste direto, por 3 anos.",
    );
  });

  it("leaves out what wasn't published, and needs both sides", () => {
    expect(contractSentence({ ...contract, price: null, deadlineDays: 200 })).toBe(
      "Município de Vale Formoso contratou Refeições Quentes do Norte, Lda para «Refeições escolares», através de ajuste direto.",
    );
    expect(contractSentence({ ...contract, suppliers: [] })).toBeNull();
    expect(
      contractSentence({ ...contract, suppliers: [...contract.suppliers, { nif: "500000013", name: "Informática Cais Novo" }] }),
    ).toMatch(/^Município de Vale Formoso contratou Refeições Quentes do Norte, Lda e Informática Cais Novo para /);
  });

  it("a value per year only for contracts longer than a year", () => {
    expect(perYear(6_600_000, 1095)).toBeCloseTo(2_200_000);
    expect(perYear(6_600_000, 365)).toBeNull();
    expect(perYear(null, 1095)).toBeNull();
    expect(perYear(1000, null)).toBeNull();
  });
});

describe("similar contracts: the same CPV, from other bodies (GET /contracts?cpv=)", () => {
  it("up to 5, never this contract or one of the same body", async () => {
    const page = await getContracts({ limit: 50 });
    const meals = page.items.find((item) => item.cpv?.code === "55524000-9")!;
    const similar = await getSimilarContracts(meals);
    expect(similar.length).toBeGreaterThan(0);
    expect(similar.length).toBeLessThanOrEqual(5);
    for (const item of similar) {
      expect(item.id).not.toBe(meals.id);
      expect(item.cpv?.code.slice(0, 2)).toBe("55");
      expect(item.entities.some((party) => meals.entities.some((own) => own.nif === party.nif))).toBe(false);
    }
  });

  it("none without a CPV, and none when the API fails", async () => {
    const page = await getContracts({ limit: 50 });
    expect(await getSimilarContracts({ ...page.items[0]!, cpv: null })).toEqual([]);
    server.use(http.get(`${API}/contracts`, () => HttpResponse.json({}, { status: 500 })));
    expect(await getSimilarContracts({ ...page.items[0]!, cpv: { code: "55524000-9", description: null } })).toEqual([]);
  });
});
