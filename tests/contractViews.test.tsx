import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Term } from "@/components/Glossary";
import { ContractRankings } from "@/components/ContractRankings";
import { ContractItem, Ranking, ShareChart, wholePercent, YearChart } from "@/components/ContractViews";
import { CountUp } from "@/components/CountUp";
import { formatEurosDetail } from "@/lib/api/contracts";

describe("the contracts charts and rankings", () => {
  it("the yearly chart puts the years in order, whatever order they come in", () => {
    render(
      <YearChart
        id="anos"
        years={[
          { year: 2014, count: 3, total: 30 },
          { year: 2012, count: 1, total: 10 },
          { year: 2013, count: 2, total: 20 },
        ]}
      />,
    );
    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent?.slice(0, 4))).toEqual(["2012", "2013", "2014"]);
  });

  it("each row's parts read apart for a screen reader or a copy, not glued together", () => {
    render(<Ranking title="Principais clientes" items={[{ key: "600000101", label: "Autoridade", count: 278, total: 134_000_000 }]} />);
    const text = screen.getByRole("listitem").textContent!;
    expect(text).toMatch(/Autoridade · 134 milhões € · 278 contratos/);
    render(<ShareChart id="x" title="Como ganhou" items={[{ key: "a", label: "Ajuste direto", count: 3, total: 10 }]} />);
    expect(screen.getAllByRole("listitem")[1]!.textContent).toMatch(/Ajuste direto · 100,0% · 10\s€ · 3 contratos/);
  });

  it("with the entity's total, each row says its share of it, in whole percents", () => {
    render(
      <Ranking
        title="Principais clientes"
        items={[
          { key: "600000101", label: "Autoridade", count: 106, total: 26_000_000 },
          { key: "", label: "Rui Exemplo", count: 1, total: 100_000 },
          { key: "", label: "Ana Exemplo", count: 1, total: 100_000 },
        ]}
        whole={149_000_000}
        shareLabel="do total"
        format={formatEurosDetail}
      />,
    );
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]!.textContent).toContain("106 contratos · 17% do total");
    // Two private individuals, no NIF: two rows, neither linked.
    expect(rows).toHaveLength(3);
    expect(rows[2]!.textContent).toContain("<1% do total");
    expect(within(rows[1]!).queryByRole("link")).toBeNull();
    expect(wholePercent(0, 10)).toBe("0%");
    expect(wholePercent(1, 0)).toBeNull();
  });
});

/** The text as read, with Intl's no-break spaces as plain ones. */
const plain = (text: string | null) => (text ?? "").replace(/\s/g, " ");

describe("each value once in the page's text, its parts apart", () => {
  it("a count-up number is one copy, not a visible one and a hidden one", () => {
    window.matchMedia = ((query: string) => ({ matches: true, media: query })) as unknown as typeof window.matchMedia;
    const { container } = render(<CountUp value={2_309_475} />);
    expect(plain(container.textContent)).toBe("2 309 475");
  });

  it("an overview ranking row: no doubled position, name · contracts · value", () => {
    render(
      <ContractRankings
        tabs={[
          {
            key: "empresas",
            label: "Empresas",
            title: "As empresas",
            items: [{ key: "500000000", label: "Infraestruturas de Portugal", count: 7530, total: 9_500_000_000 }],
            hrefs: [null],
          },
        ]}
      />,
    );
    // The position is the list's own (an <ol>, drawn by a CSS counter), so the text doesn't read "1 1".
    expect(plain(screen.getByRole("listitem").textContent)).toBe("Infraestruturas de Portugal · 7 530 contratos · 9,5 mil M€");
  });

  it("an entity ranking row has no number in its text either", () => {
    render(<Ranking title="Principais clientes" items={[{ key: "", label: "Autoridade", count: 1194, total: 8928 }]} />);
    // Four-digit numbers grouped like the rest: "1 194", "8 928 €".
    expect(plain(screen.getByRole("listitem").textContent)).toBe("Autoridade · 8 928 € · 1 194 contratos");
  });

  it("a contract in a list: the price and «sem IVA» apart", () => {
    render(
      <ul>
        <ContractItem
          contract={
            {
              id: "1",
              object: "Material de escritório",
              price: 947_560.68,
              procedure: { kind: "direct_award", label: "Ajuste direto" },
              entities: [],
              suppliers: [],
              publishedAt: "2026-05-12",
              signedAt: null,
              baseUrl: null,
            } as unknown as Parameters<typeof ContractItem>[0]["contract"]
          }
        />
      </ul>,
    );
    expect(screen.getByRole("listitem").textContent).toMatch(/947\s560,68\s€ sem IVA/);
  });
});

describe("the glossary", () => {
  it("a «?» opens the explanation with a tap or click, and Escape or a tap elsewhere closes it", () => {
    render(
      <p>
        <Term term="consórcio" explain="Um contrato adjudicado a mais do que uma empresa.">
          em consórcio
        </Term>
        <span>fora</span>
      </p>,
    );
    const button = screen.getByRole("button", { name: "O que é consórcio?" });
    // Closed, its text isn't in the page's text: not "em consórcio?Um contrato…".
    expect(screen.queryByRole("note")).toBeNull();
    expect(button.closest("p")!.textContent).toBe("em consórciofora");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("note")).toBeVisible();
    expect(button).toHaveAttribute("aria-controls", screen.getByRole("note").id);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("note")).toBeNull();
    fireEvent.click(button);
    fireEvent.click(screen.getByText("fora"));
    expect(screen.queryByRole("note")).toBeNull();
  });
});
