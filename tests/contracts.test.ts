import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  byCompetition,
  competitionOf,
  directAwardTotals,
  durationPhrase,
  formatEurosDetail,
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
  sideYears,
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
  const national = { countShare: 59.4, totalShare: 22.4 };

  it("a supplier: what it won since when, its biggest client, and how much of the value came by direct award", () => {
    const years = [
      { year: 2013, count: 1, total: 1 },
      { year: 2012, count: 1, total: 1 },
      { year: 2026, count: 1, total: 1 },
    ];
    expect(partySummary(side({ byYear: years }), "fornecedor")).toEqual([
      "Desde 2012, ganhou 391 contratos públicos, no valor de 92 milhões € sem IVA.",
      "O maior cliente é Autoridade Tributária e Aduaneira (14,7 milhões €).",
      "4,5% do valor contratado foi por ajuste direto (19,4% dos contratos).",
    ]);
    expect(sideYears(side({ byYear: years }))).toEqual({ first: 2012, last: 2026 });
    expect(sideYears(side())).toBeNull();
  });

  it("compares the value by direct award with the national average, only as above, below or in line", () => {
    expect(partySummary(side(), "fornecedor", national)[2]).toBe(
      "4,5% do valor contratado foi por ajuste direto (19,4% dos contratos), abaixo da média nacional de 22,4% do valor.",
    );
    expect(partySummary(side({ directAwardTotal: 40_000_000 }), "fornecedor", national)[2]).toBe(
      "43,5% do valor contratado foi por ajuste direto (19,4% dos contratos), acima da média nacional de 22,4% do valor.",
    );
    // Under 2 percentage points apart: in line.
    expect(partySummary(side({ directAwardTotal: 19_500_000 }), "fornecedor", national)[2]).toBe(
      "21,2% do valor contratado foi por ajuste direto (19,4% dos contratos), em linha com a média nacional de 22,4% do valor.",
    );
  });

  it("under 10 contracts: the figures, with no comparison", () => {
    const few = side({ count: 2, total: 1000, directAwards: 2, directAwardTotal: 1000 });
    expect(partySummary(few, "fornecedor", national)[2]).toBe("100,0% do valor contratado foi por ajuste direto (100,0% dos contratos).");
  });

  it("an older API without the value: the count, compared by count", () => {
    expect(partySummary(side({ directAwardTotal: null }), "fornecedor", national)[2]).toBe(
      "19,4% dos contratos foram por ajuste direto, abaixo da média nacional de 59,4%.",
    );
  });

  it("a buyer: what it awarded and its biggest supplier; one contract and no partner read right", () => {
    expect(partySummary(side({ count: 1, total: 900, directAwards: 0, counterparts: [] }), "comprador")).toEqual([
      "Celebrou 1 contrato público, no valor de 900 € sem IVA.",
      "Nenhum foi por ajuste direto.",
    ]);
    expect(partySummary(side({ byYear: [{ year: 2014, count: 1, total: 1 }] }), "comprador")[0]).toBe(
      "Desde 2014, celebrou 391 contratos públicos, no valor de 92 milhões € sem IVA.",
    );
    expect(partySummary(side(), "comprador")[1]).toBe("O maior fornecedor é Autoridade Tributária e Aduaneira (14,7 milhões €).");
  });

  it("the wider group, as the overview groups it: ajustes diretos and consultas prévias", () => {
    const byProcedure = [
      { kind: "direct_award", label: "", count: 305, total: 12_000_000 },
      { kind: "direct_award_simplified", label: "", count: 21, total: 900_000 },
      { kind: "prior_consultation", label: "", count: 392, total: 30_000_000 },
      { kind: "public_tender", label: "", count: 371, total: 106_000_000 },
    ];
    expect(byCompetition(byProcedure).limited).toEqual({ count: 718, total: 42_900_000 });
  });
});

describe("euros on the detail pages", () => {
  it("two decimals for mil milhões, one for milhões, a single million in the singular", () => {
    expect(formatEurosDetail(1_010_000_000)).toBe("1,01 mil milhões €");
    expect(formatEurosDetail(149_144_051)).toBe("149,1 milhões €");
    expect(formatEurosDetail(1_000_000)).toBe("1 milhão €");
    expect(formatEurosDetail(1_040_000)).toBe("1 milhão €");
    expect(formatEurosDetail(1_060_000)).toBe("1,1 milhões €");
    expect(formatEurosDetail(230_349.4).replace(/\s/g, " ")).toBe("230 349 €");
  });
});

describe("private individuals and names in the contract data", () => {
  const party = (nif: string, name: string, person?: boolean) => ({
    ...raw,
    entities: [{ nif: "600000001", name: "MUNICIPIO DE VALE FORMOSO" }],
    suppliers: [{ nif, name, ...(person === undefined ? {} : { person }) }],
  });

  it("a private individual's NIF is never kept, so it's never linked or sent to the page", () => {
    expect(mapContractSummary(party("123456789", "RUI CAMARA")).suppliers).toEqual([{ nif: null, name: "Rui Camara" }]);
    // A foreign ID with the same prefix but no Portuguese check digit keeps its link.
    expect(mapContractSummary(party("123456788", "FOREIGN GMBH")).suppliers[0]!.nif).toBe("123456788");
  });

  it("the API's own person flag wins over the rule", () => {
    expect(mapContractSummary(party("123456789", "EMPRESA", false)).suppliers[0]!.nif).toBe("123456789");
    expect(mapContractSummary(party("512345678", "RUI", true)).suppliers[0]!.nif).toBeNull();
  });

  it('the API\'s shape for a person (docs/contracts-api.md): nif "", person: true; a name, no link, no accents', async () => {
    expect(mapContractSummary(party("", "MARIA CAMARA", true)).suppliers).toEqual([{ nif: null, name: "Maria Camara" }]);
    server.use(
      http.get(`${API}/contracts/stats`, () =>
        HttpResponse.json({
          by: "supplier",
          items: [
            { key: "", label: "Maria Exemplo", count: 1, total: 10, person: true },
            { key: "", label: "Rui Exemplo", count: 1, total: 10, person: true },
          ],
          totals: { count: 2, total: 20 },
        }),
      ),
    );
    expect((await getContractStats("supplier")).items.map((item) => [item.key, item.label])).toEqual([
      ["", "Maria Exemplo"],
      ["", "Rui Exemplo"],
    ]);
  });

  it("names in capitals are shown for reading", () => {
    expect(mapContractSummary(party("512345678", "X")).entities[0]!.name).toBe("Município de Vale Formoso");
  });

  it("a ranking with private individuals: no NIF kept, and two people stay two rows", async () => {
    server.use(
      http.get(`${API}/contracts/stats`, () =>
        HttpResponse.json({
          by: "supplier",
          items: [
            { key: "123456789", label: "RUI EXEMPLO", count: 2, total: 20 },
            { key: "200000012", label: "ANA EXEMPLO", count: 1, total: 10 },
            { key: "512345678", label: "CLARANET PORTUGAL, S.A.", count: 1, total: 5 },
          ],
          totals: { count: 4, total: 35 },
        }),
      ),
    );
    const stats = await getContractStats("supplier");
    expect(stats.items.map((item) => [item.key, item.label])).toEqual([
      ["", "Rui Exemplo"],
      ["", "Ana Exemplo"],
      ["512345678", "Claranet Portugal, S.A."],
    ]);
  });

  it("a private individual's page: none, even by its address", async () => {
    // The API answers 404 for a private individual's NIF, as if it were in no contract.
    await expect(getContractParty("200000017")).rejects.toMatchObject({ status: 404 });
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
      "Município de Vale Formoso contratou Refeições Quentes do Norte, Lda para «Refeições escolares», por 6,6 milhões € sem IVA, por ajuste direto, por 3 anos.",
    );
    expect(contractSentence({ ...contract, deadlineDays: 30 })).toMatch(/, por 30 dias\.$/);
    expect(contractSentence({ ...contract, deadlineDays: 181 })).toMatch(/, por cerca de 6 meses\.$/);
  });

  it("leaves out what wasn't published, and needs both sides", () => {
    expect(contractSentence({ ...contract, price: null, deadlineDays: null })).toBe(
      "Município de Vale Formoso contratou Refeições Quentes do Norte, Lda para «Refeições escolares», por ajuste direto.",
    );
    expect(contractSentence({ ...contract, deadlineDays: 0 })).toMatch(/, por ajuste direto\.$/);
    expect(contractSentence({ ...contract, suppliers: [] })).toBeNull();
  });

  it.each([
    ["direct_award", "Ajuste direto", "por ajuste direto"],
    ["direct_award_simplified", "Ajuste direto simplificado", "por ajuste direto simplificado"],
    ["prior_consultation", "Consulta prévia", "por consulta prévia"],
    ["public_tender", "Concurso público", "através de concurso público"],
    ["limited_tender", "Concurso limitado", "através de concurso limitado"],
    ["framework_agreement", "Ao abrigo de acordo-quadro", "ao abrigo de um acordo-quadro"],
    ["excluded", "Contratação excluída", "em contratação excluída"],
    ["negotiation", "Procedimento de negociação", "através de procedimento de negociação"],
    ["special_sectors", "Setores especiais", "através de setores especiais"],
    ["other", "Outro procedimento", "através de outro procedimento"],
  ])("procedure %s reads «%s» as «… %s, por 3 anos.»", (kind, label, phrase) => {
    const sentence = contractSentence({ ...contract, procedure: { kind, label, published: null } });
    expect(sentence).toMatch(new RegExp(`sem IVA, ${phrase}, por 3 anos\\.$`));
    expect(sentence).not.toMatch(/através de ao abrigo/);
  });

  it("more than one supplier: hired in a consortium", () => {
    expect(
      contractSentence({ ...contract, suppliers: [...contract.suppliers, { nif: "500000013", name: "Informática Cais Novo" }] }),
    ).toMatch(/^Município de Vale Formoso contratou em consórcio Refeições Quentes do Norte, Lda e Informática Cais Novo para /);
  });

  it("how long, in words a reader would use", () => {
    expect(durationPhrase(null)).toBeNull();
    expect(durationPhrase(0)).toBeNull();
    expect(durationPhrase(1)).toBe("1 dia");
    expect(durationPhrase(30)).toBe("30 dias");
    expect(durationPhrase(181)).toBe("cerca de 6 meses");
    // A few days either side of whole years: the year.
    expect(durationPhrase(364)).toBe("1 ano");
    expect(durationPhrase(365)).toBe("1 ano");
    expect(durationPhrase(366)).toBe("1 ano");
    expect(durationPhrase(1096)).toBe("3 anos");
    // Between one and two years: months, or a year and a half.
    expect(durationPhrase(400)).toBe("cerca de 13 meses");
    expect(durationPhrase(540)).toBe("cerca de 1 ano e meio");
    expect(durationPhrase(1000)).toBe("cerca de 3 anos");
  });

  it("a value per year only for contracts longer than a year", () => {
    expect(perYear(6_600_000, 1095)).toBeCloseTo(2_200_000);
    expect(perYear(6_600_000, 365)).toBeNull();
    expect(perYear(null, 1095)).toBeNull();
    expect(perYear(1000, null)).toBeNull();
  });
});

describe("similar contracts: the same kind of purchase and a similar value (GET /contracts?cpv=)", () => {
  const item = (id: string, price: number | null, buyer: string, publishedAt = "2026-10-01", cpv = "72000000-5") => ({
    ...raw,
    id,
    price,
    publishedAt,
    entities: [{ nif: buyer, name: "Entidade" }],
    cpv: { code: cpv, description: null },
  });
  const own = mapContractSummary(item("1", 100_000, "600000001"));
  const answer = (byCpv: Record<string, ReturnType<typeof item>[]>) =>
    server.use(
      http.get(`${API}/contracts`, ({ request }) => {
        const cpv = new URL(request.url).searchParams.get("cpv")!;
        return HttpResponse.json({ items: byCpv[cpv] ?? [], nextCursor: null });
      }),
    );

  it("the closest in value first (0.25× to 4×), then the newest; never itself; at most 2 from the same buyer", async () => {
    answer({
      "72000000-5": [
        item("1", 100_000, "600000001"),
        item("2", 9_000, "600000002"),
        item("3", 110_000, "600000002"),
        item("4", 95_000, "600000001"),
        item("5", 90_000, "600000001"),
        item("6", 300_000, "600000003"),
        item("7", 110_000, "600000003", "2026-11-01"),
        item("8", 100_500, "600000001"),
      ],
    });
    const similar = (await getSimilarContracts(own))!;
    expect(similar.value).toBe("similar");
    expect(similar.scope).toBe("code");
    // 9 000 € is under a quarter: out. Of the same buyer (4, 5, 8) only the 2 closest.
    expect(similar.items.map((contract) => contract.id)).toEqual(["8", "4", "7", "3", "6"]);
  });

  it("too few with the same code: the same division too, said to be the same category", async () => {
    answer({ "72000000-5": [item("2", 120_000, "600000002")], "72": [item("3", 80_000, "600000003", "2026-10-01", "72500000-0")] });
    const similar = (await getSimilarContracts(own))!;
    expect(similar.items.map((contract) => contract.id)).toEqual(["2", "3"]);
    expect(similar.scope).toBe("division");
  });

  it("nothing of a similar value: the closest ones, said not to be similar", async () => {
    answer({ "72000000-5": [item("2", 5_000, "600000002"), item("3", 1_000_000, "600000003")] });
    const similar = (await getSimilarContracts(own))!;
    expect(similar.value).toBe("closest");
    expect(similar.items.map((contract) => contract.id)).toEqual(["3", "2"]);
  });

  it("a contract without a price: the newest of the same kind, with no claim about value", async () => {
    answer({ "72000000-5": [item("2", 5_000, "600000002", "2026-09-01"), item("3", 1_000_000, "600000003", "2026-11-01")] });
    const similar = (await getSimilarContracts({ ...own, price: null }))!;
    expect(similar.value).toBe("unknown");
    expect(similar.items.map((contract) => contract.id)).toEqual(["3", "2"]);
  });

  it("asks the API for the nearest in value (sort=closest&price=), the last 3 years: the code, then 5 digits, then the division", async () => {
    const asked: URLSearchParams[] = [];
    server.use(
      http.get(`${API}/contracts`, ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    await getSimilarContracts(own);
    expect(asked.map((params) => params.get("cpv"))).toEqual(["72000000-5", "72000", "72"]);
    expect(asked[0]!.get("sort")).toBe("closest");
    expect(asked[0]!.get("price")).toBe("100000");
    expect(asked[0]!.get("limit")).toBe("20");
    expect(asked[0]!.get("from")).toMatch(new RegExp(`^${new Date().getFullYear() - 3}-\\d{2}-\\d{2}$`));
  });

  it("too few with the same code: the same 5-digit category next, said to be the same category", async () => {
    answer({ "72000000-5": [item("2", 120_000, "600000002")], "72000": [item("3", 80_000, "600000003", "2026-10-01", "72000100-1")] });
    const similar = (await getSimilarContracts(own))!;
    expect(similar.items.map((contract) => contract.id)).toEqual(["2", "3"]);
    expect(similar.scope).toBe("category");
  });

  it("an API that doesn't sort by closeness yet (400): the 50 newest with the code, ranked here", async () => {
    const asked: URLSearchParams[] = [];
    server.use(
      http.get(`${API}/contracts`, ({ request }) => {
        const params = new URL(request.url).searchParams;
        asked.push(params);
        if (params.get("sort") === "closest") return HttpResponse.json({ error: { code: "invalid_request" } }, { status: 400 });
        return HttpResponse.json({ items: params.get("cpv") === "72000000-5" ? [item("2", 120_000, "600000002")] : [], nextCursor: null });
      }),
    );
    const similar = (await getSimilarContracts(own))!;
    expect(similar.items.map((contract) => contract.id)).toEqual(["2"]);
    expect(asked.at(-2)!.get("limit")).toBe("50");
    expect(asked.at(-2)!.get("sort")).toBeNull();
  });

  it("none without a CPV", async () => {
    expect((await getSimilarContracts({ ...own, cpv: null }))!.items).toEqual([]);
  });

  // The API rations sort=closest and answers 503 busy past that; any query can also fail with a 500 under load.
  const failing = (statuses: number[]) => {
    const asked: string[] = [];
    server.use(
      http.get(`${API}/contracts`, ({ request }) => {
        asked.push(new URL(request.url).searchParams.get("cpv")!);
        const status = statuses.shift();
        if (status) return HttpResponse.json({ error: { code: status === 503 ? "busy" : "internal" } }, { status });
        return HttpResponse.json({ items: [item("2", 120_000, "600000002")], nextCursor: null });
      }),
    );
    return asked;
  };

  it("busy: asked once more, a second later, and kept only 5 minutes", async () => {
    const asked = failing([503]);
    const calls = vi.spyOn(globalThis, "fetch");
    const started = Date.now();
    const similar = (await getSimilarContracts(own))!;
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
    expect(similar!.items.map((contract) => contract.id)).toEqual(["2"]);
    expect(asked.slice(0, 2)).toEqual(["72000000-5", "72000000-5"]);
    const revalidates = calls.mock.calls.map(([, init]) => (init as { next?: { revalidate?: number } })?.next?.revalidate);
    expect(revalidates.slice(0, 2)).toEqual([86400, 300]);
    calls.mockRestore();
  });

  it("still failing: unknown (null), never «none», and no broader scope asked", async () => {
    const asked = failing([503, 503]);
    expect(await getSimilarContracts(own)).toBeNull();
    expect(asked).toEqual(["72000000-5", "72000000-5"]);
  });

  it("a 500 is unknown too, after one more try", async () => {
    const asked = failing([500, 500]);
    expect(await getSimilarContracts(own)).toBeNull();
    expect(asked).toHaveLength(2);
  });
});
