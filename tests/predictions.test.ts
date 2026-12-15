import { describe, expect, it } from "vitest";
import { MIN_FOR_PERCENT, minimumOf, predictionAt, tallyText, timeLeft, topicInsight } from "@/components/Predictions";
import type { Prediction } from "@/lib/api/engagement";
import { myPredictionsSchema, openPredictionsSchema, predictionSchema } from "@/lib/api/engagement";

const NOW = Date.parse("2026-11-18T12:00:00Z");

describe("timeLeft", () => {
  it("counts down in minutes, hours and days, and is gone once passed", () => {
    expect(timeLeft("2026-11-18T12:15:00Z", NOW)).toBe("15 min");
    expect(timeLeft("2026-11-18T22:55:00Z", NOW)).toBe("10 h 55 min");
    expect(timeLeft("2026-11-20T12:00:00Z", NOW)).toBe("2 dias");
    expect(timeLeft("2026-11-18T11:00:00Z", NOW)).toBeNull();
    expect(timeLeft(null, NOW)).toBeNull();
  });
});

type Item = Parameters<typeof topicInsight>[0][number];
const item = (outcome: Item["outcome"], slug: string, label: string): Item => ({
  initiativeId: Math.random(),
  title: "x",
  pick: "pass",
  outcome,
  voteDate: null,
  voteResult: null,
  updatedAt: "",
  split: null,
  topics: [{ slug, label }],
  tally: null,
});

describe("topicInsight", () => {
  it("names the best and worst topics, from decided ones with at least two", () => {
    const items = [
      ...Array.from({ length: 4 }, () => item("hit", "habitacao", "Habitação")),
      item("hit", "economia", "Economia"),
      item("miss", "economia", "Economia"),
      item("miss", "economia", "Economia"),
      item(null, "economia", "Economia"),
      item("hit", "saude", "Saúde"),
    ];
    expect(topicInsight(items)).toBe("Acertas mais em habitação (4 de 4) do que em economia (1 de 3).");
  });

  it("says nothing when topics tie or there's only one", () => {
    expect(topicInsight([item("hit", "a", "A"), item("hit", "a", "A")])).toBeNull();
    expect(topicInsight([item("hit", "a", "A"), item("miss", "a", "A"), item("hit", "b", "B"), item("miss", "b", "B")])).toBeNull();
  });
});

describe("predictionSchema", () => {
  it("accepts an older answer without the new fields", () => {
    const parsed = predictionSchema.parse({ id: 1, title: "T", myPick: null, split: null });
    expect(parsed).toMatchObject({ state: "open", count: null, plain: null, topics: [], opensAt: null, threadId: null });
  });
});

describe("minForPercent: the server's fewest picks before percentages", () => {
  const raw = { id: 1, title: "T", myPick: null, split: null };
  it("is read from the item, or from the open list onto each item", () => {
    expect(predictionSchema.parse({ ...raw, minForPercent: 5 }).minForPercent).toBe(5);
    expect(openPredictionsSchema.parse({ minForPercent: 5, items: [raw] })[0]!.minForPercent).toBe(5);
    expect(
      myPredictionsSchema.parse({ record: { hits: 0, misses: 0, pending: 0, streak: 0 }, minForPercent: 5, items: [] }).minForPercent,
    ).toBe(5);
  });

  it("falls back to the site's own minimum when an older API doesn't send it", () => {
    expect(openPredictionsSchema.parse({ items: [raw] })[0]!.minForPercent).toBeNull();
    expect(predictionSchema.parse({ ...raw, minForPercent: "x" }).minForPercent).toBeNull();
    expect(minimumOf(null)).toBe(MIN_FOR_PERCENT);
    expect(minimumOf(5)).toBe(5);
  });
});

describe("tallyText", () => {
  const none = { unanimous: false, favor: [], against: [], abstention: [] };
  it("words the result by group, never by deputy totals", () => {
    expect(
      tallyText("Aprovado", {
        ...none,
        favor: [
          { party: "PSD", count: null },
          { party: "CDS-PP", count: null },
        ],
        against: [{ party: "PS", count: null }],
        abstention: [{ party: "CH", count: 3 }],
      }),
    ).toBe("Aprovado com os votos a favor de PSD e CDS-PP, contra de PS e a abstenção de CH (3)");
  });
  it("says unanimous, and falls back to the result alone", () => {
    expect(tallyText("Aprovado", { ...none, unanimous: true })).toBe("Aprovado por unanimidade");
    expect(tallyText("Rejeitado", null)).toBe("Rejeitado");
    expect(tallyText("Rejeitado", none)).toBe("Rejeitado");
  });
});

describe("predictionAt (the feed's three «Passa ou chumba?» slots)", () => {
  const item = (id: number, state: "open" | "upcoming") => ({ id, state }) as unknown as Prediction;

  it("gives each slot the next open vote", () => {
    const items = [item(1, "open"), item(2, "upcoming"), item(3, "open"), item(4, "open")];
    expect([0, 1, 2].map((index) => predictionAt(items, index)?.id)).toEqual([1, 3, 4]);
  });

  it("leaves the later slots empty with too few open votes; the first falls back to any", () => {
    const items = [item(7, "upcoming"), item(8, "upcoming")];
    expect(predictionAt(items, 0)?.id).toBe(7);
    expect(predictionAt(items, 1)).toBeNull();
    expect(predictionAt(items, 2)).toBeNull();
    expect(predictionAt([], 0)).toBeNull();
  });
});
