import { describe, expect, it } from "vitest";
import { breadcrumbs, clip, clipSentences, filteredListRobots, jsonLd } from "@/lib/seo";

describe("seo helpers", () => {
  it("clips long descriptions at a word, with an ellipsis", () => {
    const text = "palavra ".repeat(40);
    const clipped = clip(text);
    expect(clipped.length).toBeLessThanOrEqual(155);
    expect(clipped.endsWith("palavra…")).toBe(true);
    expect(clip("  curta   e   simples ")).toBe("curta e simples");
  });

  it("escapes < in JSON-LD so text can't close the script tag", () => {
    expect(jsonLd({ name: "</script><script>alert(1)</script>" })).not.toContain("<");
  });

  it("numbers breadcrumbs from 1 with absolute links", () => {
    const list = breadcrumbs([
      { name: "Parlamento", path: "/parlamento" },
      { name: "Ana", path: "/deputados/1" },
    ]);
    expect(list.itemListElement.map((item) => item.position)).toEqual([1, 2]);
    expect(list.itemListElement[1]!.item).toMatch(/^https?:\/\/.+\/deputados\/1$/);
  });

  // Google Search Console, 23 Nov: thousands of party × topic × stage lists, each its own page, near-duplicates.
  it("a list is indexed alone or with one filter; a search, a combination or a narrowing filter is kept out (links still followed)", () => {
    expect(filteredListRobots({ filters: [] })).toBeUndefined();
    expect(filteredListRobots({ filters: ["psd", null] })).toBeUndefined();
    expect(filteredListRobots({ filters: ["psd", "digital"] })).toEqual({ index: false, follow: true });
    expect(filteredListRobots({ filters: [null], narrowing: true })).toEqual({ index: false, follow: true });
    expect(filteredListRobots({ filters: [], search: "irs" })).toEqual({ index: false, follow: true });
  });
});

describe("clipSentences: a description made of whole sentences", () => {
  it("keeps the sentences that fit, never a cut one", () => {
    const text =
      "O PS é um partido de centro-esquerda fundado em 1973. " +
      "Governou Portugal em vários períodos desde 1976 e tem a maior bancada da oposição. " +
      "Terceira frase longa que já não cabe no limite de caracteres.";
    const out = clipSentences(text);
    expect(out).toBe(
      "O PS é um partido de centro-esquerda fundado em 1973. Governou Portugal em vários períodos desde 1976 e tem a maior bancada da oposição.",
    );
    expect(out).not.toMatch(/…$/);
  });

  it("keeps the first sentence whole when it alone is too long, never cut with «…»", () => {
    const long = "palavra ".repeat(40).trim() + ".";
    expect(clipSentences(`${long} Segunda frase.`)).toBe(long);
  });

  it("cuts at a word only when the text has no sentence end at all", () => {
    expect(clipSentences("palavra ".repeat(40).trim())).toMatch(/…$/);
  });
});
