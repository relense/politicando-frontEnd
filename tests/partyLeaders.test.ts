import { describe, expect, it } from "vitest";
import { mapPartyOverview } from "@/lib/api/mappers";
import { partySchema } from "@/lib/api/schemas";
import { formatMonthYear } from "@/lib/format";

const party = (leader: unknown) =>
  partySchema.parse({ slug: "livre", acronym: "L", name: "LIVRE", website: null, assemblySeats: 6, leader });

describe("formatMonthYear", () => {
  it("reads a day as its month and year", () => {
    expect(formatMonthYear("2022-05-28")).toBe("maio de 2022");
    expect(formatMonthYear(null)).toBeNull();
  });
});

describe("party leaders", () => {
  it("keeps when the leader took the post, with its source, and who shares it", () => {
    const overview = mapPartyOverview(
      party({
        name: "Ana Fictícia",
        title: "Porta-voz do LIVRE",
        deputyId: 12,
        governmentMemberId: null,
        since: "2024-03-02",
        sinceSource: "https://noticias.example/eleita",
        coLeaders: [{ name: "Rui Inventado", title: "Porta-voz do LIVRE", deputyId: null, governmentMemberId: null, since: null }],
      }),
    );
    expect(overview.leader).toEqual({
      name: "Ana Fictícia",
      title: "Porta-voz do LIVRE",
      href: "/deputados/12",
      since: "2024-03-02",
      sinceSource: "https://noticias.example/eleita",
      verified: null,
      disputed: null,
      coLeaders: [
        { name: "Rui Inventado", title: "Porta-voz do LIVRE", href: null, since: null, sinceSource: null, verified: null, disputed: null },
      ],
    });
  });

  it("gives a co-leader the leader's title when the API leaves it out (they share the post)", () => {
    const overview = mapPartyOverview(
      party({ name: "Ana Fictícia", title: "Porta-voz do LIVRE", coLeaders: [{ name: "Rui Inventado", deputyId: 13 }] }),
    );
    expect(overview.leader?.coLeaders).toMatchObject([{ name: "Rui Inventado", title: "Porta-voz do LIVRE" }]);
  });

  it("drops a source that isn't a web link, and a date that isn't a day", () => {
    const overview = mapPartyOverview(
      party({ name: "Ana Fictícia", title: "Presidente", since: "maio 2022", sinceSource: "javascript:alert(1)", coLeaders: "x" }),
    );
    expect(overview.leader).toMatchObject({ since: null, sinceSource: null, coLeaders: [] });
  });

  it("reads an older API without the new fields", () => {
    const overview = mapPartyOverview(party({ name: "Ana Fictícia", title: "Presidente" }));
    expect(overview.leader).toMatchObject({ since: null, sinceSource: null, coLeaders: [] });
  });
});
