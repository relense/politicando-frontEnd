import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { setupServer } from "msw/node";
import type { ReactNode } from "react";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ReadButton } from "@/components/ArchiveLinks";
import { StoryCard } from "@/components/StoryCard";
import { getStory } from "@/lib/api/stories";
import type { LinkArchive } from "@/lib/types";
import { handlers } from "@/mocks/handlers";

// Backend docs/archive.md: a story's sources carry `archive`; the card's «Ler no …» and «Como cada um contou» use it.
const server = setupServer(...handlers);
beforeAll(() => server.listen());
afterAll(() => server.close());
const withQueries = (node: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);

const copies = {
  arquivoPt: "https://arquivo.pt/wayback/20261020120000/https://www.exemplo.pt/a",
  wayback: null,
  archivedAt: "2026-10-20T12:00:00Z",
  checkedAt: "2026-12-01T09:00:00Z",
};
const button = (archive: LinkArchive | null) =>
  render(<ReadButton url="https://www.exemplo.pt/a" archive={archive} source="Exemplo" title="Um título" where="test" />);

describe("a story's links to its outlets", () => {
  it("the card's «Ler em» opens the copy when the lead outlet's article is gone", async () => {
    const story = (await getStory(74))!;
    withQueries(<StoryCard story={story} />);
    const read = screen.getByRole("link", { name: /^Ler em / });
    expect(read).toHaveAttribute("href", "https://arquivo.pt/wayback/20261020120000/https://www.exemplo.pt/noticia/74");
    expect(within(read).getByText("(arquivo · 20 out 2026)")).toBeInTheDocument();
  });

  it("«Ler ↗»: the original; «Arquivo ↗» to the copy when gone; «Indisponível» with none", () => {
    const ok = button({ status: "ok", ...copies });
    expect(screen.getByRole("link", { name: "Ler em Exemplo (abre num novo separador)" })).toHaveAttribute(
      "href",
      "https://www.exemplo.pt/a",
    );
    ok.unmount();

    const gone = button({ status: "broken", ...copies });
    const copy = screen.getByRole("link", {
      name: /^Cópia arquivada de Um título, 20 de outubro de 2026: já não está disponível em Exemplo/,
    });
    expect(copy).toHaveTextContent("Arquivo");
    expect(copy).toHaveAttribute("href", copies.arquivoPt);
    expect(copy).toHaveAttribute("rel", "nofollow noopener noreferrer");
    gone.unmount();

    button({ status: "broken", ...copies, arquivoPt: null });
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Indisponível")).toBeInTheDocument();
  });
});
