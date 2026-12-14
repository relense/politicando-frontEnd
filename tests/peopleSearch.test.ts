import { describe, expect, it } from "vitest";
import { mergePeople, nameScore, type RankedHit } from "@/lib/peopleSearch";

// The search page's people: deputies matched here, everyone elected locally from the API page by page (best match
// first, backend docs/places-api.md). Both are ranked the API's way so the best name comes first, whatever the kind.
const hit = (title: string, q: string): RankedHit => ({ title, meta: null, href: `/${title}`, score: nameScore(title, q) });

describe("ranking a name the API's way", () => {
  it("the exact full name, then more whole words, then more word starts, accents and case ignored", () => {
    const q = "nuno cruz";
    const exact = nameScore("Nuno Cruz", q);
    const whole = nameScore("Nuno Filipe Cruz", q);
    const starts = nameScore("Nunes Cruzeiro", "nun cruz");
    expect(exact).toEqual([1, 2, 2]);
    expect(whole).toEqual([0, 2, 2]);
    expect(nameScore("Núno CRUZ", q)).toEqual(exact);
    expect(starts).toEqual([0, 0, 2]);
    // "mar" starts "Marlene", but is only inside "Damaris".
    expect(nameScore("Marlene Sousa", "mar")).toEqual([0, 0, 1]);
    expect(nameScore("Damaris Sousa", "mar")).toEqual([0, 0, 0]);
  });
});

describe("merging deputies into the local pages", () => {
  const q = "nuno";
  const deputies = [hit("Nuno", q), hit("Nuno Gabriel", q), hit("Pedro Nunoes", q)];
  const locals = [hit("Nuno Cruz", q), hit("Anuno Silva", q)];

  it("puts a deputy before a local name it matches at least as well, the API's order kept", () => {
    expect(mergePeople(deputies, locals, true).map((item) => item.title)).toEqual([
      "Nuno",
      "Nuno Gabriel",
      "Nuno Cruz",
      "Pedro Nunoes",
      "Anuno Silva",
    ]);
  });

  it("holds back deputies that match worse than the last local name loaded, until the next page", () => {
    // More local names to come: a weaker deputy may belong after them.
    expect(mergePeople(deputies, [hit("Nuno Cruz", q)], false).map((item) => item.title)).toEqual(["Nuno", "Nuno Gabriel", "Nuno Cruz"]);
    // Nothing more to load: every deputy shows.
    expect(mergePeople(deputies, [], true).map((item) => item.title)).toEqual(["Nuno", "Nuno Gabriel", "Pedro Nunoes"]);
  });

  it("lists the same result once, but keeps different roles on the same page", () => {
    expect(mergePeople([hit("Nuno Cruz", q)], [hit("Nuno Cruz", q)], true)).toHaveLength(1);
    // A place's councils are one page: two people of the same name there, or one person on two bodies, are two results.
    const council = (meta: string): RankedHit => ({ ...hit("Nuno Cruz", q), href: "/sitios/LOCAL-151210#orgaos", meta });
    expect(
      mergePeople([], [council("Assembleia de Freguesia de S.Julião"), council("Assembleia Municipal de Setúbal")], true),
    ).toHaveLength(2);
  });
});
