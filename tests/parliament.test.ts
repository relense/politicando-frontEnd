import { describe, expect, it } from "vitest";
import {
  mapDeputyDetail,
  mapDeputyVotes,
  mapGovernment,
  mapGovernmentMemberDetail,
  mapInitiative,
  mapInitiativeDetail,
  mapParliament,
} from "@/lib/api/mappers";
import {
  deputyDetailSchema,
  deputyVotesPageSchema,
  governmentMemberDetailSchema,
  governmentSchema,
  initiativeDetailSchema,
  initiativeSchema,
  parliamentSchema,
} from "@/lib/api/schemas";
import { government, governmentMember } from "@/mocks/governmentFixtures";
import { arrangeSeats, facing, focusOf, neighbourSeat, OUTER_RADIUS, polar, seatSpacing } from "@/lib/hemicycle";
import { ageOn, majority, SEAT_ORDER } from "@/lib/parliament";
import { deputyDetail, deputyVotes, initiativeDetails, initiatives, parliament as apiParliament } from "@/mocks/parliamentFixtures";

const parliament = mapParliament(parliamentSchema.parse(apiParliament));
const { seatMap } = parliament;
const focus = focusOf(seatMap);
const spacing = seatSpacing(seatMap.seats);

describe("mock API matches the real API's schemas", () => {
  it("parses the parliament, initiatives and a deputy profile", () => {
    expect(parliament.seatMap.seats).toHaveLength(230);
    expect(parliament.deputies).toHaveLength(230);
    expect(initiatives.every((item) => initiativeSchema.safeParse(item).success)).toBe(true);
    expect(initiativeDetails.every((item) => initiativeDetailSchema.safeParse(item).success)).toBe(true);
    expect(deputyDetailSchema.safeParse(deputyDetail(1000, [])).success).toBe(true);
  });

  it("seats every party as many times as it has deputies", () => {
    for (const group of parliament.groups) {
      expect(seatMap.seats.filter((seat) => seat.partySlug === group.party.slug)).toHaveLength(group.seats);
      // A não inscrito has no party: counted by their group.
      expect(parliament.deputies.filter((deputy) => (deputy.partySlug ?? "ninsc") === group.party.slug)).toHaveLength(group.seats);
    }
  });
});

describe("seat map geometry", () => {
  it("sizes seats from the real gaps and turns them towards the Mesa", () => {
    expect(spacing).toBeGreaterThan(0.02);
    expect(spacing).toBeLessThan(0.05);
    expect(facing({ x: focus.x, y: 0 }, focus)).toBeCloseTo(0);
    expect(facing({ x: 0, y: focus.y }, focus)).toBeCloseTo(-90);
    expect(facing({ x: seatMap.width, y: focus.y }, focus)).toBeCloseTo(90);
  });

  it("moves along the same row with left and right", () => {
    for (const seat of seatMap.seats) {
      const here = polar(seat, focus);
      for (const direction of ["left", "right"] as const) {
        const next = neighbourSeat(seatMap.seats, seat, direction, focus, spacing);
        if (!next) continue;
        const there = polar(next, focus);
        expect(Math.abs(there.radius - here.radius)).toBeLessThanOrEqual(spacing / 2);
        expect(direction === "left" ? there.angle > here.angle : there.angle < here.angle).toBe(true);
      }
    }
  });

  it("moves to the row behind or in front with up and down", () => {
    const front = [...seatMap.seats].sort((a, b) => polar(a, focus).radius - polar(b, focus).radius)[0]!;
    const back = neighbourSeat(seatMap.seats, front, "back", focus, spacing)!;
    expect(polar(back, focus).radius).toBeGreaterThan(polar(front, focus).radius);
    expect(neighbourSeat(seatMap.seats, front, "front", focus, spacing)).toBeUndefined();
  });
});

describe("parliament mappers and helpers", () => {
  it("upgrades the Parliament's http links and strips markup from titles", () => {
    const initiative = mapInitiative(initiativeSchema.parse({ ...initiatives[0]!, title: "Lei &amp; <b>ordem</b>" }));
    expect(initiative.title).toBe("Lei & ordem");
    expect(initiative.textUrl).toMatch(/^https:\/\//);
    const unsafe = mapInitiative(initiativeSchema.parse({ ...initiatives[0]!, textUrl: "javascript:alert(1)" }));
    expect(unsafe.textUrl).toBeNull();
  });

  it("reads the initiative's page on parlamento.pt (backend: pageUrl); without it, or unsafe, the same address from its id", () => {
    const page = "https://www.parlamento.pt/ActividadeParlamentar/Paginas/DetalheIniciativa.aspx?BID=315671";
    expect(mapInitiative(initiativeSchema.parse({ ...initiatives[0]!, pageUrl: page })).pageUrl).toBe(page);
    const own = `https://www.parlamento.pt/ActividadeParlamentar/Paginas/DetalheIniciativa.aspx?BID=${initiatives[0]!.id}`;
    expect(mapInitiative(initiativeSchema.parse({ ...initiatives[0]!, pageUrl: "javascript:alert(1)" })).pageUrl).toBe(own);
    const older: Record<string, unknown> = { ...initiatives[0]! };
    delete older.pageUrl;
    expect(mapInitiative(initiativeSchema.parse(older)).pageUrl).toBe(own);
  });

  it("keeps split votes: a number means only that many of the group's deputies", () => {
    const detail = mapInitiativeDetail(initiativeDetailSchema.parse(initiativeDetails[0]!));
    expect(detail.votes[0]!.against).toContainEqual({ partySlug: "ps", count: 1 });
    expect(detail.votes[0]!.named).toHaveLength(1);
  });

  it("fills a deputy profile with safe defaults when extras are missing", () => {
    const sparse = deputyDetailSchema.parse({ ...deputyDetail(1000, [])!, education: null, committees: undefined, partyInfo: null });
    const detail = mapDeputyDetail(sparse);
    expect(detail.education).toEqual([]);
    expect(detail.committees).toEqual([]);
    expect(detail.party).toBeNull();
  });

  it("knows the majority and a deputy's age", () => {
    expect(majority(230)).toBe(116);
    const now = new Date(2026, 10, 15);
    expect(ageOn("1978-11-11", now)).toBe(48);
    expect(ageOn("1978-11-20", now)).toBe(47);
    expect(ageOn(null, now)).toBeNull();
  });
});

describe("arrangeSeats", () => {
  const layout = arrangeSeats(seatMap.seats, focus, SEAT_ORDER);
  const centre = focusOf(layout);

  it("keeps every official seat once, with its number and party", () => {
    expect(layout.seats).toHaveLength(230);
    expect(new Set(layout.seats.map((seat) => seat.number)).size).toBe(230);
    for (const seat of layout.seats) {
      expect(seatMap.seats.find((official) => official.number === seat.number)!.partySlug).toBe(seat.partySlug);
    }
  });

  it("draws a half ring with no overlapping seats, inside the box", () => {
    const gap = seatSpacing(layout.seats);
    expect(gap).toBeGreaterThan(OUTER_RADIUS / 20);
    for (const seat of layout.seats) {
      const { radius, angle } = polar(seat, centre);
      expect(radius).toBeLessThanOrEqual(OUTER_RADIUS + 0.001);
      expect(angle).toBeGreaterThan(0);
      expect(angle).toBeLessThan(Math.PI);
      expect(seat.x).toBeGreaterThan(0);
      expect(seat.x).toBeLessThan(layout.width);
    }
  });

  it("puts the parties left to right in the given order", () => {
    const meanAngle = (slug: string) => {
      const angles = layout.seats.filter((seat) => seat.partySlug === slug).map((seat) => polar(seat, centre).angle);
      return angles.reduce((a, b) => a + b, 0) / angles.length;
    };
    expect(meanAngle("ps")).toBeGreaterThan(meanAngle("psd"));
    expect(meanAngle("psd")).toBeGreaterThan(meanAngle("chega"));
    expect(meanAngle("pcp")).toBeGreaterThan(meanAngle("ps"));
  });
});

describe("Government and votes", () => {
  it("parses the Government, linking a minister who came from Parliament to their deputy record", () => {
    const parsed = mapGovernment(governmentSchema.parse(government));
    expect(parsed.primeMinister?.kind).toBe("prime_minister");
    expect(parsed.ministries[0]!.area).toBe("primeiro-ministro");
    const fromParliament = parsed.ministries.flatMap((ministry) => (ministry.minister ? [ministry.minister] : [])).find((m) => m.deputyId);
    expect(fromParliament?.partySlug).toBe("psd");
    expect(parsed.former[0]!.endDate).toBe("2026-02-11");
  });

  it("parses a member's page and drops unsafe links", () => {
    const raw = governmentMember(parsedId(), [])!;
    const member = mapGovernmentMemberDetail(
      governmentMemberDetailSchema.parse({ ...raw, links: [...raw.links!, { network: "Mau", url: "javascript:alert(1)" }] }),
    );
    expect(member.links.every((link) => link.url.startsWith("https://"))).toBe(true);
    expect(member.positions[0]!.title).toBe("Primeiro-Ministro");
  });

  it("reads what each ministry and member does, with its source and whether AI wrote it; an older API leaves them empty", () => {
    const raw = governmentSchema.parse(government);
    const parsed = mapGovernment(raw);
    const finance = parsed.ministries.find((ministry) => ministry.area === "financas")!;
    expect(finance.summary).toMatch(/^Trata /);
    expect(finance.source).toEqual({ label: expect.stringContaining("Decreto-Lei"), url: expect.stringMatching(/^https:\/\//) });
    expect(finance.aiGenerated).toBe(true);
    expect(finance.minister?.summary).toBeTruthy();
    // Secretaries of state have one too, from their delegation order; one with no order found yet has none.
    expect(finance.secretaries[0]!.summary).toBeTruthy();
    const education = parsed.ministries.find((ministry) => ministry.area === "educacao")!;
    expect(education.secretaries[0]!.summary).toBeNull();

    const older = governmentSchema.parse({
      ...government,
      ministries: government.ministries!.map(({ area, name, minister, secretaries }) => ({ area, name, minister, secretaries })),
    });
    const plain = mapGovernment(older).ministries.find((ministry) => ministry.area === "financas")!;
    expect(plain).toMatchObject({ summary: null, source: null, aiGenerated: false });

    // A source that isn't a web address isn't linked.
    const unsafe = governmentSchema.parse({
      ...government,
      ministries: government.ministries!.map((ministry) => ({ ...ministry, source: { label: "Lei", url: "javascript:alert(1)" } })),
    });
    expect(mapGovernment(unsafe).ministries[1]!.source).toEqual({ label: "Lei", url: null });
  });

  it("reads a member's post explained and what they did in practice, dropping items without a safe source", () => {
    const raw = governmentMember(parsedId(), [])!;
    const member = mapGovernmentMemberDetail(
      governmentMemberDetailSchema.parse({
        ...raw,
        inPractice: [
          ...raw.inPractice!,
          { date: "2026-01-02", text: "Sem fonte", url: "javascript:alert(1)", sourceLabel: "x", aiGenerated: true },
        ],
      }),
    );
    expect(member.role?.oneLiner).toBeTruthy();
    expect(member.role?.duties.length).toBeGreaterThanOrEqual(2);
    expect(member.role?.aiGenerated).toBe(true);
    expect(member.inPractice.length).toBe(raw.inPractice!.length);
    expect(member.inPractice.every((item) => item.url.startsWith("https://"))).toBe(true);

    const older = { ...raw } as Record<string, unknown>;
    delete older.role;
    delete older.inPractice;
    const plain = mapGovernmentMemberDetail(governmentMemberDetailSchema.parse(older));
    expect(plain.role).toBeNull();
    expect(plain.inPractice).toEqual([]);
  });

  it("works out a deputy's votes from their group, naming those who broke ranks", () => {
    const deputy = parliament.deputies.find((item) => item.partySlug === "ps")!;
    const page = mapDeputyVotes(deputyVotesPageSchema.parse({ ...deputyVotes(deputy.id)!, nextCursor: null }));
    expect(page.votes.length).toBeGreaterThan(0);
    expect(page.votes.every((vote) => (vote.position === null) === (vote.basis === "absent" || vote.basis === "unknown"))).toBe(true);
    const { favor, against, abstention, absent, unknown } = page.summary;
    expect(favor + against + abstention + absent + unknown).toBe(page.votes.length);
  });

  it("reads the votes with an individual record and how many of them went against the group; null from an older API", () => {
    const raw = { ...deputyVotes(parliament.deputies[0]!.id)!, nextCursor: null };
    const page = mapDeputyVotes(
      deputyVotesPageSchema.parse({ ...raw, summary: { ...raw.summary, votesRecorded: 9, votesInferred: 2317, againstCaucus: 7 } }),
    );
    expect(page.summary.caucus).toEqual({ recorded: 9, inferred: 2317, against: 7 });
    const older: Record<string, unknown> = { ...raw.summary };
    for (const key of ["votesRecorded", "votesInferred", "againstCaucus"]) delete older[key];
    expect(mapDeputyVotes(deputyVotesPageSchema.parse({ ...raw, summary: older })).summary.caucus).toBeNull();
  });

  it("reads coverage and absent groups on initiatives", () => {
    const detail = mapInitiativeDetail(initiativeDetailSchema.parse({ ...initiativeDetails[0]!, articles: [] }));
    expect(detail.coverage.articles).toBe(3);
    expect(detail.votes[0]!.absent).toEqual([{ partySlug: "jpp", count: null }]);
  });

  it("reads «O que propõe», with the document it was written from", () => {
    const summary = {
      text: "Propõe alargar a licença.",
      source: "https://app.parlamento.pt/doc.pdf",
      generated: true,
      updatedAt: "2026-12-14",
    };
    const detail = mapInitiativeDetail(initiativeDetailSchema.parse({ ...initiativeDetails[0]!, summary }));
    expect(detail.summary).toEqual({ text: "Propõe alargar a licença.", source: "https://app.parlamento.pt/doc.pdf", generated: true });
  });

  it("leaves «O que propõe» out when absent, empty or malformed, and drops a source that isn't a web link", () => {
    const parse = (summary: unknown) => mapInitiativeDetail(initiativeDetailSchema.parse({ ...initiativeDetails[0]!, summary })).summary;
    expect(parse(undefined)).toBeNull();
    expect(parse(null)).toBeNull();
    expect(parse({ text: "   ", source: null, generated: true })).toBeNull();
    expect(parse({ text: 42 })).toBeNull();
    expect(parse({ text: "Propõe <b>x</b> e y.", source: "javascript:alert(1)" })).toEqual({
      text: "Propõe x e y.",
      source: null,
      generated: true,
    });
  });
});

function parsedId() {
  return governmentSchema.parse(government).primeMinister!.id;
}
