import { describe, expect, it } from "vitest";
import { GLOSSARY } from "@/lib/glossary";
import { aiSummariesNote, quickQuestions, ROLE_PATHS, TIERS, titleNoteHeading } from "@/lib/governmentExplained";

describe("the Government explained", () => {
  it("asks the quick questions in the member's gender, and only asks about secretaries of state on a minister's page", () => {
    const minister = quickQuestions("minister", "F");
    expect(minister.map((item) => item.question)).toEqual([
      "Foi eleita para este cargo?",
      "Quem a pode afastar?",
      "O que é um secretário de Estado?",
    ]);
    expect(minister[0]!.answer).toMatch(/^Não\. Os ministros não são eleitos/);
    const secretary = quickQuestions("secretary_of_state", "M");
    expect(secretary.map((item) => item.question)).toEqual(["Foi eleito para este cargo?", "Quem o pode afastar?"]);
    expect(secretary[0]!.answer).toContain("secretários de Estado");
    expect(quickQuestions("prime_minister", "M")[1]!.answer).toContain("moção de censura");
  });

  it("heads the title's note «Porquê «de Estado»?» only for a minister of state", () => {
    expect(titleNoteHeading("Ministro de Estado e das Finanças")).toBe("Porquê «de Estado»?");
    expect(titleNoteHeading("Ministra de Estado e dos Negócios Estrangeiros")).toBe("Porquê «de Estado»?");
    expect(titleNoteHeading("Secretário de Estado do Orçamento")).toBe("Sobre o título");
  });

  it("has a tier per kind of post, and a page explained only where one is written", () => {
    expect(TIERS.map((tier) => tier.kind)).toEqual(["prime_minister", "minister", "secretary_of_state"]);
    expect(Object.keys(ROLE_PATHS)).toEqual(["prime_minister"]);
    expect(GLOSSARY["Conselho de Ministros"]).toBeTruthy();
  });
});

describe("aiSummariesNote", () => {
  it("says the law alone when only ministers' summaries show", () => {
    expect(aiSummariesNote(false)).toBe("texto gerado por IA a partir da lei orgânica do Governo.");
  });
  it("adds the delegation orders when a secretary of state's summary shows: theirs come from their despacho", () => {
    expect(aiSummariesNote(true)).toBe(
      "texto gerado por IA a partir da lei orgânica do Governo e dos despachos de delegação de competências.",
    );
  });
});
