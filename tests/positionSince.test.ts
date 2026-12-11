import { describe, expect, it } from "vitest";
import { mapDeputyDetail } from "@/lib/api/mappers";
import { deputyDetailSchema } from "@/lib/api/schemas";
import { formatTenure } from "@/lib/format";

/* How long someone has held a post, for the deputy page's «Cargo»: whole months, rounded down, so never overstated. */
describe("formatTenure", () => {
  const today = new Date("2026-12-11T10:00:00Z");

  it("counts whole months, then years and months", () => {
    expect(formatTenure("2026-07-12", today)).toBe("4 meses");
    expect(formatTenure("2026-07-11", today)).toBe("5 meses");
    expect(formatTenure("2026-11-11", today)).toBe("1 mês");
    expect(formatTenure("2025-12-11", today)).toBe("1 ano");
    expect(formatTenure("2025-11-10", today)).toBe("1 ano e 1 mês");
    expect(formatTenure("2022-05-28", today)).toBe("4 anos e 6 meses");
    expect(formatTenure("2016-12-11", today)).toBe("10 anos");
  });

  it("says «menos de um mês» for under a month", () => {
    expect(formatTenure("2026-11-12", today)).toBe("menos de um mês");
    expect(formatTenure("2026-12-11", today)).toBe("menos de um mês");
  });

  it("gives nothing for a date in the future, missing or broken", () => {
    expect(formatTenure("2027-01-01", today)).toBeNull();
    expect(formatTenure(null, today)).toBeNull();
    expect(formatTenure("julho 2026", today)).toBeNull();
  });
});

const deputy = (extra: Record<string, unknown>) =>
  deputyDetailSchema.parse({
    id: 7356,
    name: "Ana Fictícia",
    group: "L",
    party: "livre",
    constituency: "Lisboa",
    positions: ["Porta-voz do LIVRE", "Vice-Presidente da Comissão de Ambiente e Energia"],
    fullName: "Ana Maria Fictícia",
    active: true,
    initiatives: { total: 0, approved: 0, latest: [] },
    ...extra,
  });

describe("when a deputy's posts started", () => {
  it("reads each post's start and its source", () => {
    const detail = mapDeputyDetail(
      deputy({
        positionDates: [
          { title: "Porta-voz do LIVRE", since: "2026-07-12", source: "https://noticias.example/eleitos" },
          { title: "Vice-Presidente da Comissão de Ambiente e Energia", since: "2025-06-20", source: "https://www.parlamento.pt/x" },
        ],
      }),
    );
    expect(detail.positionDates).toEqual([
      { title: "Porta-voz do LIVRE", since: "2026-07-12", source: "https://noticias.example/eleitos" },
      { title: "Vice-Presidente da Comissão de Ambiente e Energia", since: "2025-06-20", source: "https://www.parlamento.pt/x" },
    ]);
  });

  it("never keeps a date without its source, nor one that isn't a day", () => {
    const detail = mapDeputyDetail(
      deputy({
        positionDates: [
          { title: "Porta-voz do LIVRE", since: "2026-07-12", source: null },
          { title: "A", since: "2026-07-12", source: "javascript:alert(1)" },
          { title: "B", since: "julho de 2026", source: "https://noticias.example/x" },
          { title: "C", since: null, source: "https://noticias.example/x" },
        ],
      }),
    );
    expect(detail.positionDates).toEqual([]);
  });

  it("reads an older API without the field", () => {
    expect(mapDeputyDetail(deputy({})).positionDates).toEqual([]);
    expect(mapDeputyDetail(deputy({ positionDates: "x" })).positionDates).toEqual([]);
  });
});
