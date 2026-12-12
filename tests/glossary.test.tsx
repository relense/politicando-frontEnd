import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Term } from "@/components/Glossary";
import { GLOSSARY, meaningIn } from "@/lib/glossary";

const page = (term: React.ReactNode) =>
  render(
    <p>
      {term}
      <span>fora</span>
    </p>,
  );

describe("a word with its meaning (Term)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("is the word itself, a button named by what it says; closed, its meaning isn't in the page's text", () => {
    page(<Term id="veto">vetos</Term>);
    const word = screen.getByRole("button", { name: "vetos" });
    expect(word).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(word.closest("p")!.textContent).toBe("vetosfora");
  });

  it("shows the meaning after the pointer rests on it for a moment, and hides it when the pointer leaves", () => {
    page(<Term id="veto">vetos</Term>);
    const word = screen.getByRole("button", { name: "vetos" });
    fireEvent.pointerEnter(word.parentElement!, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByRole("tooltip")).toHaveTextContent(GLOSSARY.veto);
    expect(word).toHaveAttribute("aria-describedby", screen.getByRole("tooltip").id);
    fireEvent.pointerLeave(word.parentElement!, { pointerType: "mouse" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("the pointer can move onto the meaning to read it: it stays open while over the word or its meaning", () => {
    page(<Term id="veto">vetos</Term>);
    const word = screen.getByRole("button", { name: "vetos" });
    fireEvent.pointerEnter(word.parentElement!, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(500));
    // Moving from the word to its meaning stays inside the same box: no leave.
    fireEvent.pointerOver(screen.getByRole("tooltip"), { pointerType: "mouse" });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    expect(word.parentElement!.contains(screen.getByRole("tooltip"))).toBe(true);
  });

  it("a pointer that passes by without resting opens nothing", () => {
    page(<Term id="veto">vetos</Term>);
    const word = screen.getByRole("button", { name: "vetos" });
    fireEvent.pointerEnter(word.parentElement!, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(100));
    fireEvent.pointerLeave(word.parentElement!, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("a tap or click keeps it open (also after the pointer leaves); again, Escape or a tap elsewhere closes it", () => {
    page(<Term id="promulgada">promulgadas</Term>);
    const word = screen.getByRole("button", { name: "promulgadas" });
    fireEvent.click(word);
    expect(word).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("tooltip")).toHaveTextContent(GLOSSARY.promulgada);
    fireEvent.pointerLeave(word.parentElement!, { pointerType: "mouse" });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.click(word);
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.click(word);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.click(word);
    fireEvent.click(screen.getByText("fora"));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("a click while the hover has it open keeps it open, rather than closing it", () => {
    page(<Term id="veto">vetos</Term>);
    const word = screen.getByRole("button", { name: "vetos" });
    fireEvent.pointerEnter(word.parentElement!, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(500));
    fireEvent.click(word);
    fireEvent.pointerLeave(word.parentElement!, { pointerType: "mouse" });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
  });

  it("a touch doesn't count as resting: only the tap opens it", () => {
    page(<Term id="veto">vetos</Term>);
    const word = screen.getByRole("button", { name: "vetos" });
    fireEvent.pointerEnter(word.parentElement!, { pointerType: "touch" });
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("takes its own explanation too (the API's, for example), and without one is just the word", () => {
    const { unmount } = page(<Term explain="Convida pelo menos três empresas.">Consulta prévia</Term>);
    fireEvent.click(screen.getByRole("button", { name: "Consulta prévia" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent("Convida pelo menos três empresas.");
    unmount();
    page(<Term explain={null}>Outro</Term>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Outro")).toBeInTheDocument();
  });
});

describe("the glossary", () => {
  it("is one short line per word, in plain words", () => {
    for (const explain of Object.values(GLOSSARY)) {
      expect(explain.length).toBeLessThanOrEqual(160);
      expect(explain).toMatch(/\.$/);
    }
  });
});

describe("the glossary word in the API's phrases", () => {
  it("finds the step a vote or phase is about", () => {
    expect(meaningIn("Votação na generalidade")).toBe("generalidade");
    expect(meaningIn("Votação final global")).toBe("votação final global");
    expect(meaningIn("Baixa comissão para discussão na especialidade")).toBe("especialidade");
    expect(meaningIn("Envio para promulgação")).toBe("promulgada");
    expect(meaningIn("Vetada por inconstitucionalidade")).toBe("veto por inconstitucionalidade");
    expect(meaningIn("Discussão em Plenário")).toBe("plenário");
    expect(meaningIn("Entrada")).toBeNull();
    expect(meaningIn(null)).toBeNull();
  });
});
