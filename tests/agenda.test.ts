import { describe, expect, it } from "vitest";
import {
  daysOfEvents,
  agendaListing,
  isOver,
  isLive,
  mapUrl,
  monthGrid,
  nextBroadcasts,
  nextEventOf,
  placeLabel,
  summaryParts,
  toIcs,
  type AgendaItem,
} from "@/lib/agenda";
import { setupServer } from "msw/node";
import { afterAll, beforeAll } from "vitest";
import { getAgenda, getNextEvent, mapAgendaItem } from "@/lib/api/agenda";
import { handlers } from "@/mocks/handlers";

const server = setupServer(...handlers);
beforeAll(() => server.listen());
afterAll(() => server.close());

const base: AgendaItem = {
  id: "x1",
  kind: "parliament",
  title: "Debate; com vírgulas, e tudo",
  summary: "Linha um\nLinha dois",
  start: "2026-11-20T15:00:00Z",
  end: "2026-11-20T18:00:00Z",
  allDay: false,
  status: "scheduled",
  place: { name: "Assembleia da República", address: null, municipality: "Lisboa", district: "Lisboa", lat: null, lng: null },
  online: null,
  attend: { open: true, how: null, url: null },
  organizer: null,
  parties: [],
  sourceUrl: null,
  featured: false,
};

describe("agenda", () => {
  it("writes a calendar file with escaped text and UTC times", () => {
    const ics = toIcs(base, "https://politicando.pt/agenda#evento-x1", new Date("2026-11-16T10:00:00Z"));
    expect(ics).toContain("DTSTART:20261120T150000Z\r\n");
    expect(ics).toContain("DTEND:20261120T180000Z\r\n");
    expect(ics).toContain("SUMMARY:Debate\\; com vírgulas\\, e tudo\r\n");
    expect(ics).toContain("DESCRIPTION:Linha um\\nLinha dois");
    expect(ics).toContain("LOCATION:Assembleia da República\\, Lisboa");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("turns any line break into \\n and folds lines past 75 octets (RFC 5545)", () => {
    const long = "Ponto 1\r\nPonto 2\rPonto 3 " + "á".repeat(80);
    const ics = toIcs({ ...base, summary: long }, "https://politicando.pt/agenda");
    expect(ics).not.toMatch(/\r(?!\n)/);
    const lines = ics.split("\r\n");
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    // Unfolded, the text is whole.
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("DESCRIPTION:Ponto 1\\nPonto 2\\nPonto 3 " + "á".repeat(80));
  });

  it("gives an all-day event over several days its end as the day after", () => {
    const ics = toIcs({ ...base, allDay: true, start: "2026-11-21", end: "2026-11-23" }, "https://politicando.pt/agenda");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261121");
    expect(ics).toContain("DTEND;VALUE=DATE:20261124");
  });

  it("maps unknown kinds to other, drops unsafe links and reads a bare date as all day", () => {
    const item = mapAgendaItem({
      id: "7",
      kind: "rally",
      title: "T",
      start: "2026-12-01",
      parties: [],
      online: { url: "javascript:alert(1)" },
      sourceUrl: "ftp://x",
    });
    expect(item).toMatchObject({ id: "7", kind: "other", allDay: true, online: null, sourceUrl: null, status: "scheduled" });
  });

  it("links a place to the map by coordinates, else by address", () => {
    expect(mapUrl({ ...base.place!, lat: 38.7, lng: -9.1 })).toContain("mlat=38.7");
    expect(mapUrl(base.place!)).toContain("search?query=Assembleia");
  });

  it("filters by kind and picks the featured event for the front page", async () => {
    const page = await getAgenda({ kinds: ["party"] });
    expect(page?.items.map((item) => item.kind)).toEqual(["party"]);
    expect((await getNextEvent())?.id).toBe("plenario-1");
  });

  it("says each part of a place once", () => {
    const place = {
      name: "Assembleia da República",
      address: "Palácio de São Bento, Lisboa",
      municipality: "Lisboa",
      district: "Lisboa",
      lat: null,
      lng: null,
    };
    expect(placeLabel(place)).toBe("Assembleia da República, Palácio de São Bento, Lisboa");
    const hall = {
      ...place,
      name: "Salão Nobre da Câmara Municipal de Lisboa",
      address: "Salão Nobre da Câmara Municipal de Lisboa, Lisboa",
    };
    expect(placeLabel(hall)).toBe("Salão Nobre da Câmara Municipal de Lisboa");
  });

  it("tidies the Parliament's agenda: no repeated title or hour, speaking times as pairs", () => {
    const title = "Debate na especialidade do Orçamento do Estado para 2027";
    const summary = [
      "ORDEM DO DIA",
      "10H00",
      title,
      "Proposta de Lei n.º 110/XVII/2.ª (GOV)",
      "GOV",
      "120 m",
      "PSD",
      "96 m",
      "Total",
      "216 m",
    ].join("\n");
    expect(summaryParts(summary, title)).toEqual({
      lines: ["Proposta de Lei n.º 110/XVII/2.ª (GOV)"],
      times: [
        { who: "GOV", minutes: 120 },
        { who: "PSD", minutes: 96 },
      ],
      total: 216,
    });
    expect(summaryParts("10h30 - Gonçalo de Oliveira", "Audiências").lines).toEqual(["10h30 - Gonçalo de Oliveira"]);
  });
});

describe("nextEventOf: the front page's «Próximo evento»", () => {
  const at = (id: string, start: string, extra: Partial<AgendaItem> = {}): AgendaItem => ({ ...base, id, start, end: null, ...extra });
  const noon = Date.parse("2026-11-19T12:19:00Z");
  it("skips a timed event that already started and has no end (19 Nov: 10:00 shown past noon)", () => {
    const items = [at("debate", "2026-11-19T10:00:00+00:00"), at("forum", "2026-11-19T12:20:00+00:00")];
    expect(nextEventOf(items, noon)?.id).toBe("forum");
  });
  it("keeps one still running until its end, and all-day ones for the whole day", () => {
    expect(nextEventOf([at("running", "2026-11-19T11:00:00Z", { end: "2026-11-19T13:00:00Z" })], noon)?.id).toBe("running");
    expect(nextEventOf([at("day", "2026-11-19", { allDay: true })], noon)?.id).toBe("day");
    expect(nextEventOf([at("yesterday", "2026-11-18", { allDay: true })], noon)).toBeNull();
  });
  it("prefers the editors' pick among those still to come, and never a cancelled one", () => {
    const items = [
      at("past-pick", "2026-11-19T09:00:00Z", { featured: true }),
      at("cancelled", "2026-11-19T13:00:00Z", { status: "cancelled" }),
      at("next", "2026-11-19T14:00:00Z"),
      at("pick", "2026-11-20T10:00:00Z", { featured: true }),
    ];
    expect(nextEventOf(items, noon)?.id).toBe("pick");
    expect(nextEventOf(items.slice(0, 3), noon)?.id).toBe("next");
  });
});

describe("isOver: /agenda hides what started more than an hour ago", () => {
  const at = (id: string, start: string, extra: Partial<AgendaItem> = {}): AgendaItem => ({ ...base, id, start, end: null, ...extra });
  const now = Date.parse("2026-12-15T21:00:00Z");
  it("hides a timed event once an hour has passed since it started", () => {
    expect(isOver(at("morning", "2026-12-15T08:30:00Z"), now)).toBe(true);
    expect(isOver(at("hour", "2026-12-15T20:00:00Z"), now)).toBe(true);
  });
  it("keeps one that started less than an hour ago, or hasn't started", () => {
    expect(isOver(at("recent", "2026-12-15T20:01:00Z"), now)).toBe(false);
    expect(isOver(at("later", "2026-12-15T22:00:00Z"), now)).toBe(false);
  });
  it("keeps one still running by its own end, and all-day events", () => {
    expect(isOver(at("congress", "2026-12-15T09:00:00Z", { end: "2026-12-15T23:00:00Z" }), now)).toBe(false);
    expect(isOver(at("congress", "2026-12-15T09:00:00Z", { end: "2026-12-15T18:00:00Z" }), now)).toBe(true);
    expect(isOver(at("day", "2026-12-15", { allDay: true }), now)).toBe(false);
  });
});

describe("agendaListing: what /agenda lists, and the count over every page", () => {
  const at = (id: string, start: string): AgendaItem => ({ ...base, id, start, end: null });
  const now = Date.parse("2026-12-15T21:00:00Z");
  const morning = at("morning", "2026-12-15T08:30:00Z");
  const evening = at("evening", "2026-12-15T22:00:00Z");
  const tomorrow = at("tomorrow", "2026-12-16T10:00:00Z");
  const later = at("later", "2026-12-20T10:00:00Z");
  // The calendar's events: same filters, from today, every page.
  const upcoming = [morning, evening, tomorrow, later];

  it("hides what started over an hour ago, and the count leaves out every hidden one", () => {
    const first = agendaListing({ items: [morning, evening], total: 4 }, upcoming, now, { started: false, further: false });
    expect(first.items.map((item) => item.id)).toEqual(["evening"]);
    expect(first).toMatchObject({ total: 3, hidden: 1 });
  });
  it("says the same count on a later page, where none are hidden, and still offers the toggle", () => {
    const second = agendaListing({ items: [tomorrow, later], total: 4 }, upcoming, now, { started: false, further: true });
    expect(second.items).toHaveLength(2);
    expect(second).toMatchObject({ total: 3, hidden: 1 });
  });
  it("shows everything, and the API's count, when asked for what started", () => {
    expect(agendaListing({ items: [morning, evening], total: 4 }, upcoming, now, { started: true, further: false })).toMatchObject({
      total: 4,
      hidden: 1,
    });
    expect(agendaListing({ items: [morning], total: 4 }, upcoming, now, { started: true, further: false }).items).toHaveLength(1);
  });
  it("without the calendar, counts this page on the first one, and gives no count further on rather than a wrong one", () => {
    expect(agendaListing({ items: [morning, evening], total: 4 }, null, now, { started: false, further: false })).toMatchObject({
      total: 3,
      hidden: 1,
    });
    expect(agendaListing({ items: [tomorrow], total: 4 }, null, now, { started: false, further: true }).total).toBeNull();
  });
});

describe("the side calendar", () => {
  it("lays a month out in weeks from Monday, blank before the 1st and after the last day", () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    const weeks = monthGrid("2026-12");
    expect(weeks[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(weeks.at(-1)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    // February 2027 starts on a Monday: no blank first.
    expect(monthGrid("2027-02")[0]![0]).toBe("2027-02-01");
  });

  it("puts each event on its Lisbon day, an event over several days on each of them, cancelled ones too", () => {
    const items: AgendaItem[] = [
      { ...base, id: "late", start: "2026-12-15T23:30:00Z", end: null },
      { ...base, id: "congress", start: "2026-12-19", end: "2026-12-21", allDay: true },
      { ...base, id: "off", start: "2026-12-16T10:00:00Z", status: "cancelled" },
    ];
    const days = daysOfEvents(items);
    expect(days.get("2026-12-15")?.map((item) => item.id)).toEqual(["late"]);
    expect(days.get("2026-12-16")?.map((item) => item.id)).toEqual(["off"]);
    expect(["2026-12-19", "2026-12-20", "2026-12-21"].map((day) => days.get(day)?.[0]?.id)).toEqual(["congress", "congress", "congress"]);
    expect(days.has("2026-12-22")).toBe(false);
  });
});

describe("«Como assistir»: the Parliament's next sessions on Canal Parlamento", () => {
  const plenary = (id: string, start: string, end: string | null, extra: Partial<AgendaItem> = {}): AgendaItem => ({
    ...base,
    id,
    start,
    end,
    ...extra,
  });
  const now = Date.parse("2026-12-16T15:30:00Z");

  it("is live only between a known start and end: without an end it never says so", () => {
    expect(isLive(plenary("a", "2026-12-16T15:00:00Z", "2026-12-16T18:00:00Z"), now)).toBe(true);
    expect(isLive(plenary("b", "2026-12-16T15:00:00Z", null), now)).toBe(false);
    expect(isLive(plenary("c", "2026-12-16T16:00:00Z", "2026-12-16T18:00:00Z"), now)).toBe(false);
    expect(isLive(plenary("d", "2026-12-16T15:00:00Z", "2026-12-16T18:00:00Z", { status: "cancelled" }), now)).toBe(false);
    expect(isLive(plenary("e", "2026-12-16", "2026-12-16", { allDay: true }), now)).toBe(false);
  });

  it("lists the Parliament's sessions running now or still to start, soonest first, leaving out the rest", () => {
    const items = [
      plenary("over", "2026-12-16T09:00:00Z", "2026-12-16T12:00:00Z"),
      plenary("started-no-end", "2026-12-16T15:00:00Z", null),
      plenary("live", "2026-12-16T15:00:00Z", "2026-12-16T18:00:00Z"),
      plenary("tomorrow", "2026-12-17T15:00:00Z", null),
      plenary("cancelled", "2026-12-17T10:00:00Z", null, { status: "cancelled" }),
      plenary("committee", "2026-12-17T09:00:00Z", null, { kind: "committee" }),
      plenary("friday", "2026-12-18T10:00:00Z", null),
      plenary("later", "2026-12-22T15:00:00Z", null),
    ];
    expect(nextBroadcasts(items, now, 3).map((item) => item.id)).toEqual(["live", "tomorrow", "friday"]);
  });
});
