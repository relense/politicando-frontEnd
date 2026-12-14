import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AiNotice } from "@/components/AiNotice";
import { aiPost } from "@/lib/ai";

describe("the AI label", () => {
  it("says it plainly, with a link to how we use AI", () => {
    const { container } = render(<AiNotice variant="full" />);
    expect(container.textContent).toBe("Texto gerado por inteligência artificial. Não foi revisto por uma pessoa. Como usamos IA");
    expect(screen.getByRole("link", { name: "Como usamos IA" })).toHaveAttribute("href", "/sobre#inteligencia-artificial");
  });

  it("is two words on cards, with no link inside a link", () => {
    const { container } = render(<AiNotice />);
    expect(container.textContent).toBe("Gerado por IA");
    expect(container.querySelector("a")).toBeNull();
  });

  it("marks the studio's posts (the newsroom byline), not a named author's or an opinion piece", () => {
    expect(aiPost({ kind: "article", authorName: "Redação Politicando" })).toBe("text");
    expect(aiPost({ kind: "article", authorName: null })).toBe("text");
    expect(aiPost({ kind: "podcast", authorName: "Redação Politicando" })).toBe("audio");
    expect(aiPost({ kind: "article", authorName: "Rita Fictícia" })).toBeNull();
    expect(aiPost({ kind: "opinion", authorName: "Redação Politicando" })).toBeNull();
  });
});
