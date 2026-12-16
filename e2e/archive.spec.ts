import { expect, test } from "@playwright/test";
import { noSeriousA11yIssues } from "./helpers";

// Backend docs/archive.md: a news item's `archive`, an editorial post's `links`. The mock's cases are in mocks/fixtures.ts.
const button = (page: import("@playwright/test").Page) => page.getByRole("link", { name: /^Ler o artigo completo em/ });

test("a news item that's still there links to the original, as always", async ({ page }) => {
  for (const id of [75, 71]) {
    await page.goto(`/article/${id}`);
    await expect(button(page)).toHaveAttribute("href", `https://www.exemplo.pt/noticia/${id}`);
    await expect(page.getByText(/arquivo ·/)).toHaveCount(0);
  }
});

test("a news item that's gone opens its archived copy, with a quiet note", async ({ page }) => {
  await page.goto("/article/74");
  await expect(button(page)).toHaveAttribute("href", "https://arquivo.pt/wayback/20261020120000/https://www.exemplo.pt/noticia/74");
  await expect(button(page)).toHaveAttribute("rel", "nofollow noopener noreferrer");
  await expect(page.getByText("(arquivo · 20 out 2026)")).toBeVisible();
  // The citation in the structured data stays the original.
  expect(await page.locator('script[type="application/ld+json"]').allTextContents()).toEqual(
    expect.arrayContaining([expect.stringContaining('"isBasedOn":"https://www.exemplo.pt/noticia/74"')]),
  );
  await noSeriousA11yIssues(page);

  // Not a .pt site: the Wayback Machine's copy.
  await page.goto("/article/73");
  await expect(button(page)).toHaveAttribute("href", "https://web.archive.org/web/20261020120000/https://example.com/noticia/73");
});

test("a news item that's gone with no copy has no dead link", async ({ page }) => {
  await page.goto("/article/72");
  await expect(button(page)).toHaveCount(0);
  await expect(page.getByText(/^Já não está disponível em /)).toBeVisible();
  await expect(page.locator('a[href="https://www.exemplo.pt/noticia/72"]')).toHaveCount(0);
  await noSeriousA11yIssues(page);
});

test("a post's sources: a gone link opens its copy, a lost one is plain text, a working one is as always", async ({ page }) => {
  await page.goto("/editorial/como-se-faz-uma-lei");
  const body = page.locator(".post-body");
  await expect(body.getByRole("link", { name: "Uma notícia que saiu do ar" })).toHaveAttribute(
    "href",
    "https://arquivo.pt/wayback/20261101090000/https://www.exemplo.pt/fonte-retirada",
  );
  await expect(body.getByText("(arquivo · 1 nov 2026)")).toBeVisible();
  await expect(body.getByRole("link", { name: "Uma notícia que se perdeu" })).toHaveCount(0);
  await expect(body.getByRole("listitem").filter({ hasText: "Uma notícia que se perdeu" })).toContainText("(link indisponível)");
  await expect(body.getByRole("link", { name: "Uma notícia que continua lá" })).toHaveAttribute(
    "href",
    "https://www.exemplo.pt/fonte-ativa",
  );
  await noSeriousA11yIssues(page);
});
