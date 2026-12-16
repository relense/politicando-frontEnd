import { delay, http, HttpResponse } from "msw";

/**
 * Fictional public contracts for the mock API: invented bodies, companies and NIFs, shaped like BASE's data as
 * the backend serves it (docs/contracts-api.md).
 */

const API = "*/api/v2";

const PROCEDURES = [
  ["direct_award", "Ajuste direto", "A entidade pública escolhe a empresa e convida-a diretamente, sem concorrência aberta."],
  ["direct_award_simplified", "Ajuste direto simplificado", "Ajuste direto para compras de valor muito baixo, com menos formalidades."],
  ["prior_consultation", "Consulta prévia", "A entidade convida pelo menos três empresas à sua escolha a apresentar propostas."],
  ["public_tender", "Concurso público", "Qualquer empresa pode concorrer. O anúncio é público e ganha a melhor proposta."],
  ["limited_tender", "Concurso limitado", "Concurso em duas fases: primeiro escolhem-se as empresas qualificadas."],
  ["framework_agreement", "Ao abrigo de acordo-quadro", "Compra feita a empresas já selecionadas num concurso anterior."],
] as const;

const BODIES = [
  { nif: "600000001", name: "Município de Vale Formoso", person: false },
  { nif: "600000002", name: "Hospital de Serra Alta, EPE", person: false },
  // In capitals and without accents, as BASE publishes many names: shown as "Serviços Municipalizados de Água de Serra Alta".
  { nif: "600000003", name: "SERVICOS MUNICIPALIZADOS DE AGUA DE SERRA ALTA", person: false },
];

/** A public company that also sells to other bodies: both sides, more value as a supplier (the entity page's tabs). */
const BOTH = { nif: "600000004", name: "Serviços Partilhados de Serra Alta, EPE", person: false };

/** A private individual's NIF (starting with 2): the API never sends it and answers 404 for its page. */
const PERSON_NIF = "200000017";

const SUPPLIERS = [
  { nif: "500000011", name: "Refeições Quentes do Norte, Lda", person: false },
  { nif: "500000012", name: "Construções Pedra Lisa, S.A.", person: false },
  { nif: "500000013", name: "Informática Cais Novo, Unipessoal", person: false },
  // A private individual: `person: true`, and the NIF never sent (docs/contracts-api.md).
  { nif: "", name: "Joana Exemplo", person: true },
];

const PLACES = [
  { key: "LOCAL-010100", name: "Águeda", text: "Portugal, Aveiro, Águeda" },
  { key: "LOCAL-110600", name: "Lisboa", text: "Portugal, Lisboa, Lisboa" },
  { key: "LOCAL-111100", name: "Sintra", text: "Portugal, Lisboa, Sintra" },
];

const OBJECTS = [
  "AQUISIÇÃO DE SERVIÇOS DE FORNECIMENTO DE REFEIÇÕES ESCOLARES",
  "Empreitada de requalificação da Rua das Flores",
  "Aquisição de licenças de software de gestão documental",
  "Prestação de serviços de manutenção de espaços verdes",
  "Aquisição de material de escritório",
];

/** Each object's main CPV, in the same order; one contract has none (docs/contracts-api.md: `cpv` can be null). */
const CPVS = [
  { code: "55524000-9", description: "Serviços de fornecimento de refeições para escolas" },
  { code: "45233140-2", description: "Obras rodoviárias" },
  { code: "48311000-1", description: "Pacote de software de gestão de documentos" },
  { code: "77310000-6", description: "Serviços de plantação e manutenção de zonas verdes" },
  { code: "30192000-1", description: "Material de escritório" },
];

/** 30 contracts, newest first, cycling through the procedures, bodies, suppliers and places. */
export const contracts = Array.from({ length: 30 }, (_, index) => {
  // A few simplified direct awards, counted with the direct awards on an entity's card and listed apart.
  const [kind, label] = PROCEDURES[index % 4 === 3 ? 3 : index % 4 === 2 ? 2 : index % 8 === 1 ? 1 : 0]!;
  const place = PLACES[index % PLACES.length]!;
  const day = String(28 - (index % 28)).padStart(2, "0");
  return {
    id: String(20_000_000 - index),
    object: index === 0 ? "<b>Aquisição</b> de serviços de limpeza" : `${OBJECTS[index % OBJECTS.length]} – AD_${100 + index}/2026`,
    procedure: { kind, label, published: label },
    contractTypes: ["Aquisição de serviços"],
    cpv: index === 0 ? { code: "90910000-9", description: "Serviços de limpeza" } : index === 9 ? null : CPVS[index % CPVS.length]!,
    price: 1000 * ((index * 7919) % 150) + 450.5,
    publishedAt: `2026-${index < 15 ? "10" : "09"}-${day}`,
    // Some signed the year before (published this year): an entity's yearly chart has more than one bar.
    signedAt: index % 6 === 3 ? `2025-12-${day}` : `2026-${index < 15 ? "09" : "08"}-${day}`,
    entities: [BODIES[index % BODIES.length]!],
    // One contract in a consortium: two suppliers, each counting its full price.
    suppliers: index === 12 ? [SUPPLIERS[0]!, SUPPLIERS[2]!] : [SUPPLIERS[index % SUPPLIERS.length]!],
    places: [place.text],
    baseUrl: `https://www.base.gov.pt/Base4/pt/detalhe/?type=contratos&id=${20_000_000 - index}`,
    placeKey: place.key,
  };
});

const summary = (contract: (typeof contracts)[number]) => {
  const { placeKey: _placeKey, ...rest } = contract;
  void _placeKey;
  return rest;
};

const detail = (contract: (typeof contracts)[number]) => {
  const procedure = PROCEDURES.find(([kind]) => kind === contract.procedure.kind)!;
  const place = PLACES.find((item) => item.key === contract.placeKey)!;
  return {
    ...summary(contract),
    description: "Serviços de limpeza das instalações municipais durante doze meses.",
    procedureExplained: procedure[2],
    basePrice: contract.price + 5000,
    effectivePrice: null,
    // Mostly a year; a three-year one (with a value per year) and a 30-day one.
    deadlineDays: contract.id === "19999995" ? 1095 : contract.id === "19999988" ? 30 : 365,
    municipalities: [{ key: place.key, name: place.name }],
    legalBasis: "Artigo 20.º, n.º 1, alínea d) do Código dos Contratos Públicos",
    directAwardReason: contract.procedure.kind === "direct_award" ? "Urgência imperiosa (exemplo fictício)" : null,
    frameworkAgreement: null,
    centralized: false,
    invited: contract.procedure.kind === "prior_consultation" ? 3 : null,
    documentsUrl: null,
    status: null,
  };
};

const UPDATED = { updatedAt: "2026-11-15 10:43:39.927567+00", source: "https://dados.gov.pt/pt/datasets/exemplo/" };

type Contract = (typeof contracts)[number];

function filtered(params: URLSearchParams): Contract[] {
  const procedure = params.get("procedure");
  const entity = params.get("entity");
  const supplier = params.get("supplier");
  const place = params.get("place");
  const q = params.get("q")?.toLowerCase();
  // A division ("55"), a category (the first 5 digits, "55524") or a full code, with or without the check digit.
  const cpv = params.get("cpv")?.split("-")[0];
  return contracts.filter(
    (item) =>
      (!procedure || item.procedure.kind === procedure) &&
      (!entity || item.entities.some((party) => party.nif === entity)) &&
      (!supplier || item.suppliers.some((party) => party.nif === supplier)) &&
      (!place || item.placeKey === place) &&
      (!q || item.object.toLowerCase().includes(q)) &&
      (!cpv || (cpv.length < 8 ? item.cpv?.code.startsWith(cpv) : item.cpv?.code.split("-")[0] === cpv) === true),
  );
}

type Group = { key: string; label: string; count: number; total: number; person?: boolean };

/** Rows by key; a private individual keeps a row of their own, with `key: ""` and `person: true`. */
const groupBy = (items: Contract[], keyOf: (item: Contract) => { key: string; label: string; person?: boolean }[]) => {
  const groups = new Map<string, Group>();
  for (const item of items) {
    for (const { key, label, person } of keyOf(item)) {
      const id = person ? `person:${label}` : key;
      const group = groups.get(id) ?? { key: person ? "" : key, label, count: 0, total: 0, ...(person === undefined ? {} : { person }) };
      group.count++;
      group.total += item.price;
      groups.set(id, group);
    }
  }
  return [...groups.values()];
};

const partyRow = (party: { nif: string; name: string; person: boolean }) => ({ key: party.nif, label: party.name, person: party.person });

const totals = (items: Contract[]) => ({ count: items.length, total: items.reduce((sum, item) => sum + item.price, 0) });

/** Totals per key, biggest first: the parties endpoint's breakdowns. */
const breakdown = <K extends string, V>(items: Contract[], field: K, of: (item: Contract) => V) =>
  [...Map.groupBy(items, of)]
    .map(([value, group]) => ({ [field]: value, ...totals(group) }) as { [P in K]: V } & ReturnType<typeof totals>)
    .sort((a, b) => b.total - a.total);

const side = (items: Contract[], other: (item: Contract) => { nif: string; name: string; person: boolean }[]) => ({
  ...totals(items),
  directAwards: items.filter((item) => item.procedure.kind.startsWith("direct_award")).length,
  directAwardTotal: totals(items.filter((item) => item.procedure.kind.startsWith("direct_award"))).total,
  byProcedure: breakdown(items, "kind", (item) => item.procedure.kind).map((group) => ({
    ...group,
    label: items.find((item) => item.procedure.kind === group.kind)!.procedure.label,
  })),
  byYear: breakdown(items, "year", (item) => Number(item.signedAt.slice(0, 4))).sort((a, b) => a.year - b.year),
  byCpv: breakdown(items, "division", (item) => item.cpv?.code.slice(0, 2) ?? null),
  consortium: totals(items.filter((item) => item.suppliers.length > 1)),
  counterparts: groupBy(items, (item) =>
    other(item)
      .filter((party) => party.nif || party.person)
      .map(partyRow),
  )
    .sort((a, b) => b.total - a.total)
    .slice(0, 10),
});

const fail = (status: number, code: string) => HttpResponse.json({ error: { code, message: code } }, { status });

/** A NIF the mock API is always too busy to answer for. */
export const BUSY_NIF = "500000099";

/** A place whose rankings by entity and supplier are slow and then busy, as production's were before they were stored. */
export const SLOW_RANKINGS_PLACE = "LOCAL-010100";

export const contractHandlers = [
  http.get(`${API}/contracts/procedures`, ({ request }) => {
    const params = new URL(request.url).searchParams;
    params.delete("procedure");
    const items = filtered(params);
    // Big made-up totals on top of the 30 listed, so the counter looks like the real thing.
    return HttpResponse.json({
      items: PROCEDURES.map(([kind, label, plain], index) => {
        const own = items.filter((item) => item.procedure.kind === kind);
        return { kind, label, plain, count: own.length + 1000 * (6 - index), total: totals(own).total + 1e8 * (6 - index) };
      }),
    });
  }),
  http.get(`${API}/contracts/stats`, async ({ request }) => {
    const params = new URL(request.url).searchParams;
    const by = params.get("by");
    if ((by === "entity" || by === "supplier") && params.get("place") === SLOW_RANKINGS_PLACE) {
      await delay(8_000);
      return fail(503, "busy");
    }
    const items = filtered(params);
    const limit = Number(params.get("limit") ?? 20);
    let groups;
    if (by === "year") groups = groupBy(items, (item) => [{ key: item.publishedAt.slice(0, 4), label: item.publishedAt.slice(0, 4) }]);
    else if (by === "entity") groups = groupBy(items, (item) => item.entities.map(partyRow));
    else if (by === "supplier")
      groups = groupBy(items, (item) => item.suppliers.filter((party) => party.nif || party.person).map(partyRow));
    else if (by === "municipality")
      groups = groupBy(items, (item) => [{ key: item.placeKey, label: PLACES.find((place) => place.key === item.placeKey)!.name }]);
    else return fail(400, "invalid_request");
    if (by === "year") {
      groups.unshift({ key: "2025", label: "2025", count: 12, total: 2_500_000 });
      groups.sort((a, b) => a.key.localeCompare(b.key));
    } else groups = groups.sort((a, b) => b.total - a.total).slice(0, limit);
    return HttpResponse.json({ by, items: groups, totals: totals(items), ...UPDATED });
  }),
  http.get(`${API}/contracts/parties/:nif`, ({ params }) => {
    const nif = String(params.nif);
    // A private individual: no page, as if the NIF were in no contract.
    if (nif === PERSON_NIF) return fail(404, "not_found");
    // The API overloaded: it answers 503 busy (with Retry-After) instead of hanging.
    if (nif === BUSY_NIF) return fail(503, "busy");
    if (nif === BOTH.nif)
      return HttpResponse.json({
        ...BOTH,
        person: false,
        asEntity: side(contracts.slice(0, 3), (item) => item.suppliers),
        asSupplier: side(contracts.slice(3, 15), (item) => item.entities),
        latest: contracts.slice(0, 10).map(summary),
      });
    const party = [...BODIES, ...SUPPLIERS].find((item) => item.nif === nif);
    if (!party) return fail(404, "not_found");
    const asEntity = contracts.filter((item) => item.entities.some((other) => other.nif === nif));
    const asSupplier = contracts.filter((item) => item.suppliers.some((other) => other.nif === nif));
    return HttpResponse.json({
      nif,
      name: party.name,
      person: false,
      asEntity: side(asEntity, (item) => item.suppliers),
      asSupplier: side(asSupplier, (item) => item.entities),
      latest: [...asEntity, ...asSupplier].slice(0, 10).map(summary),
    });
  }),
  http.get(`${API}/contracts/:id`, ({ params }) => {
    if (!/^\d{1,12}$/.test(String(params.id))) return fail(400, "invalid_request");
    const contract = contracts.find((item) => item.id === params.id);
    return contract ? HttpResponse.json(detail(contract)) : fail(404, "not_found");
  }),
  http.get(`${API}/contracts`, ({ request }) => {
    const params = new URL(request.url).searchParams;
    const limit = Number(params.get("limit") ?? 20);
    const start = Number(params.get("cursor") ?? 0);
    const sort = params.get("sort");
    if (sort && !["date", "price", "closest"].includes(sort)) return fail(400, "invalid_request");
    let sorted = [...filtered(params)];
    if (sort === "price") sorted.sort((a, b) => b.price - a.price);
    if (sort === "closest") {
      // Nearest in price as a ratio (twice and half are as far), ties to the newest; no price, left out.
      const price = Number(params.get("price"));
      if (!params.get("price") || !(price > 0)) return fail(400, "price_required");
      const far = (item: Contract) => Math.abs(Math.log(item.price / price));
      sorted = sorted.filter((item) => item.price > 0).sort((a, b) => far(a) - far(b) || b.publishedAt.localeCompare(a.publishedAt));
    }
    const items = sorted.slice(start, start + limit).map(summary);
    return HttpResponse.json({ items, nextCursor: start + limit < sorted.length ? String(start + limit) : null });
  }),
];
