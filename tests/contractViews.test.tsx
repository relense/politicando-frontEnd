import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Term } from "@/components/Glossary";
import { Ranking, ShareChart, wholePercent, YearChart } from "@/components/ContractViews";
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
    const note = screen.getByRole("note", { hidden: true });
    expect(note).not.toBeVisible();
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(note).toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(note).not.toBeVisible();
    fireEvent.click(button);
    fireEvent.click(screen.getByText("fora"));
    expect(note).not.toBeVisible();
  });
});
