import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ArticleDetail } from "@/components/ArticleDetail";
import { mapArticle } from "@/lib/api/mappers";
import { renderMarkdown } from "@/lib/markdown";

// The other switch position (lib/archive.ts ARCHIVE_LINKS_MODE): the original plus a small «arquivo» link to its copy.
vi.mock("@/lib/archive", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/archive")>();
  return {
    ...original,
    archivedLink: (url: string | null, archive: Parameters<typeof original.archivedLink>[1]) =>
      original.archivedLink(url, archive, "always"),
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ back: vi.fn(), push: vi.fn() }), usePathname: () => "/" }));

const copies = {
  arquivoPt: "https://arquivo.pt/wayback/20261020120000/https://www.exemplo.pt/a",
  wayback: "https://web.archive.org/web/20261020120000/https://www.exemplo.pt/a",
  archivedAt: "2026-10-20T12:00:00Z",
  checkedAt: "2026-12-01T09:00:00Z",
};

describe("always mode", () => {
  it("an article's page: the original button, then «arquivo» to the copy", () => {
    const article = mapArticle({
      id: 1,
      title: "Um título",
      url: "https://www.exemplo.pt/a",
      source: "exemplo.pt",
      imageUrl: null,
      publishedAt: "2026-10-30T12:00:00.000Z",
      commentCount: 0,
      parties: [],
      excerpt: "",
      archive: { status: "ok", ...copies },
    });
    render(<ArticleDetail article={article} />);
    expect(screen.getByRole("link", { name: /^Ler o artigo completo em/ })).toHaveAttribute("href", "https://www.exemplo.pt/a");
    const copy = screen.getByRole("link", { name: "Cópia arquivada de Um título, 20 de outubro de 2026 (abre num novo separador)" });
    expect(copy).toHaveTextContent("arquivo");
    expect(copy).toHaveAttribute("href", copies.arquivoPt);
    expect(copy).toHaveAttribute("rel", "nofollow noopener noreferrer");
  });

  it("an inline link: the original, then («arquivo»); a gone one still swaps to the copy", () => {
    const html = (status: "ok" | "broken") =>
      renderToStaticMarkup(
        <>{renderMarkdown("[a](https://www.exemplo.pt/a)", undefined, { "https://www.exemplo.pt/a": { status, ...copies } })}</>,
      );
    expect(html("ok")).toContain('<a href="https://www.exemplo.pt/a"');
    expect(html("ok")).toContain(`(<a href="${copies.arquivoPt}" target="_blank" rel="nofollow noopener noreferrer"`);
    expect(html("broken")).not.toContain('href="https://www.exemplo.pt/a"');
    expect(html("broken")).toContain("(arquivo · 20 out 2026)");
  });
});
