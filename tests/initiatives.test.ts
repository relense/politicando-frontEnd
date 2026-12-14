import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { getInitiatives } from "@/lib/api/client";
import { mapInitiative } from "@/lib/api/mappers";
import { getInitiativeTopics, getPresidency, mapPresidency, presidencySchema } from "@/lib/api/presidency";
import { initiativeSchema } from "@/lib/api/schemas";
import {
  hasPlainTitle,
  headlineOf,
  presidencyLabel,
  stageProgress,
  stageTone,
  stageDate,
  vetoNote,
  votesAfterVeto,
} from "@/lib/initiatives";
import { handlers } from "@/mocks/handlers";
import type { InitiativePresidency } from "@/lib/types";
import { initiatives } from "@/mocks/parliamentFixtures";
import { presidency } from "@/mocks/presidencyFixtures";

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("stageProgress", () => {
  it("walks a law from submission to publication", () => {
    expect(stageProgress("submitted", true)).toMatchObject({ reached: 1, ended: null, vetoed: false });
    expect(stageProgress("committee", true).reached).toBe(2);
    expect(stageProgress("approved", true).reached).toBe(3);
    expect(stageProgress("awaiting_president", true).reached).toBe(4);
    expect(stageProgress("published", true)).toMatchObject({ reached: 5, steps: ["Entregue", "Em debate", "Votada", "Presidente", "Lei"] });
  });

  it("gives each stage its colour family", () => {
    expect(stageTone("debate")).toBe("debate");
    expect(stageTone("approved_in_principle")).toBe("debate");
    expect(stageTone("awaiting_president")).toBe("president");
    expect(stageTone("published", true)).toBe("law");
    expect(stageTone("published", false)).toBe("approved");
    expect(stageTone("vetoed")).toBe("stopped");
    expect(stageTone("withdrawn")).toBe("withdrawn");
  });

  it("stops recommendations at the vote, and marks ended paths and vetoes", () => {
    const recommendation = stageProgress("published", false);
    expect(recommendation.steps).not.toContain("Presidente");
    expect(recommendation.reached).toBe(recommendation.steps.length);
    expect(stageProgress("rejected", true)).toMatchObject({ ended: "rejected", reached: 3 });
    expect(stageProgress("withdrawn", false)).toMatchObject({ ended: "withdrawn", reached: 1 });
    expect(stageProgress("vetoed", true)).toMatchObject({ vetoed: true, reached: 4 });
  });
});

describe("plain language", () => {
  const base = mapInitiative(initiativeSchema.parse(initiatives[0]!));

  it("maps plain, topics and presidency, and survives their absence", () => {
    expect(base.plain?.title).toBeTruthy();
    const bare = mapInitiative(initiativeSchema.parse({ ...initiatives[0]!, plain: undefined, topics: undefined, presidency: undefined }));
    expect(bare).toMatchObject({ plain: null, topics: [], presidency: null });
    expect(headlineOf(bare)).toBe(bare.title);
    expect(hasPlainTitle(bare)).toBe(false);

    // The API sends a null plain title when it couldn't make one: the official title is used, and the rest stays.
    const untitled = mapInitiative(initiativeSchema.parse({ ...initiatives[0]!, plain: { ...initiatives[0]!.plain!, title: null } }));
    expect(headlineOf(untitled)).toBe(untitled.title);
    expect(hasPlainTitle(untitled)).toBe(false);
    expect(untitled.plain?.type.label).toBeTruthy();
  });

  it("drops unknown stages and presidency states instead of failing", () => {
    const odd = mapInitiative(
      initiativeSchema.parse({
        ...initiatives[0]!,
        plain: { title: "X", type: { label: "Lei" }, status: { label: "Algo", stage: "teleported" } },
        presidency: { status: "abducted" },
      }),
    );
    expect(odd.plain).toMatchObject({ status: { stage: null }, type: { makesLaw: true, explainer: "" } });
    expect(odd.presidency).toBeNull();
  });

  it("says when a veto was overcome", () => {
    const presidency = {
      status: "promulgated" as const,
      sentAt: null,
      promulgatedAt: "2026-10-09",
      vetoedAt: null,
      promulgationRecorded: true,
      vetoKind: null,
      constitutionalCourt: [],
      vetoes: [],
      by: null,
    };
    expect(presidencyLabel(presidency)).toBe("Promulgada");
    expect(presidencyLabel({ ...presidency, vetoedAt: "2026-06-15" })).toBe("Vetada e depois promulgada");
    expect(presidencyLabel({ ...presidency, status: "vetoed", promulgatedAt: null, vetoKind: "unconstitutionality" })).toBe(
      "Vetada por inconstitucionalidade",
    );
  });
});

describe("a veto and then the promulgation, explained", () => {
  const promulgated: InitiativePresidency = {
    status: "promulgated",
    sentAt: "2026-02-01",
    promulgatedAt: "2026-05-03",
    vetoedAt: "2026-03-12",
    promulgationRecorded: true,
    vetoKind: "political",
    constitutionalCourt: [],
    vetoes: [{ date: "2026-03-12", kind: "political", constitutionalCourt: [] }],
    by: null,
  };

  it("says when it was vetoed, that Parliament passed it again, and when it was promulgated", () => {
    expect(vetoNote(promulgated)).toBe("Vetada a 12-03-2026. O Parlamento voltou a aprová-la e foi promulgada a 03-05-2026.");
  });

  it("names a veto for unconstitutionality, counts several vetoes, and uses the publication date when the promulgation's isn't known", () => {
    const court = {
      ...promulgated,
      vetoKind: "unconstitutionality" as const,
      vetoes: [{ date: "2026-03-12", kind: "unconstitutionality" as const, constitutionalCourt: [] }],
    };
    expect(vetoNote(court)).toBe(
      "Vetada por inconstitucionalidade a 12-03-2026. O Parlamento voltou a aprová-la e foi promulgada a 03-05-2026.",
    );
    const twice = {
      ...promulgated,
      vetoedAt: "2026-04-01",
      vetoes: [
        { date: "2026-03-12", kind: "political" as const, constitutionalCourt: [] },
        { date: "2026-04-01", kind: "political" as const, constitutionalCourt: [] },
      ],
    };
    expect(vetoNote(twice)).toBe("Vetada 2 vezes, a última a 01-04-2026. O Parlamento voltou a aprová-la e foi promulgada a 03-05-2026.");
    expect(vetoNote({ ...promulgated, promulgatedAt: null, promulgationRecorded: false }, "2026-05-10")).toBe(
      "Vetada a 12-03-2026. O Parlamento voltou a aprová-la, foi promulgada e publicada a 10-05-2026.",
    );
  });

  it("is nothing unless it was vetoed and then promulgated", () => {
    expect(vetoNote({ ...promulgated, vetoedAt: null, vetoes: [] })).toBeNull();
    expect(vetoNote({ ...promulgated, status: "vetoed", promulgatedAt: null })).toBeNull();
  });

  it("finds Parliament's votes after the first veto, up to the promulgation, oldest first", () => {
    const vote = (id: string, date: string | null) => ({
      id,
      date,
      phase: "Votação",
      result: "Aprovado",
      unanimous: false,
      favor: [],
      against: [],
      abstention: [],
      absent: [],
      named: [],
    });
    const votes = [
      vote("final", "2026-01-20"),
      vote("again", "2026-04-20"),
      vote("first-again", "2026-03-30"),
      vote("later", "2026-06-01"),
      vote("undated", null),
    ];
    expect(votesAfterVeto(votes, promulgated).map((item) => item.id)).toEqual(["first-again", "again"]);
    expect(votesAfterVeto(votes, { ...promulgated, vetoedAt: null, vetoes: [] })).toEqual([]);
  });
});

describe("presidency api", () => {
  it("loads the President and filters initiatives by the President's decision and topic", async () => {
    const data = await getPresidency();
    expect(data.president.name).toBe("Teresa Albuquerque");
    expect(data.legislation.pendingNow.every((item) => item.presidency?.status === "pending")).toBe(true);

    const vetoed = await getInitiatives({ presidency: "vetoed" });
    expect(vetoed.initiatives.length).toBeGreaterThan(0);
    expect(vetoed.initiatives.every((item) => item.presidency?.status === "vetoed")).toBe(true);

    const { items } = await getInitiativeTopics();
    const housing = await getInitiatives({ topic: "habitacao", limit: 50 });
    expect(housing.initiatives).toHaveLength(items.find((topic) => topic.slug === "habitacao")!.count);
  });

  it("keeps only https photos and safe links", () => {
    const data = mapPresidency(
      presidencySchema.parse({
        ...presidency,
        president: { ...presidency.president, photoUrl: "http://x/y.jpg", url: "javascript:alert(1)" },
      }),
    );
    expect(data.president.photoUrl).toBeNull();
    expect(data.president.url).toBeNull();
  });
});

describe("stageDate: the latest stage's date on the list", () => {
  const now = Date.parse("2026-11-19T12:00:00Z");
  it("is when it was updated when it's today or before", () => {
    expect(stageDate("2026-11-18", now)).toEqual({ date: "2026-11-18", scheduled: false });
    expect(stageDate("2026-11-19", now)).toEqual({ date: "2026-11-19", scheduled: false });
  });
  it("is the day the Parliament scheduled when it's still to come (OE2027: «Marcada para 23-11-2026»)", () => {
    expect(stageDate("2026-11-23", now)).toEqual({ date: "2026-11-23", scheduled: true });
  });
  it("is nothing without a date", () => {
    expect(stageDate(null, now)).toBeNull();
  });
});
