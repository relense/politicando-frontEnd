import { expect, test } from "@playwright/test";
import { noSeriousA11yIssues } from "./helpers";

const FIRST = "/podcast/2026-12-14-o-orcamento-na-reta-final";

test("/podcast leads to every episode, on the blog's Podcasts filter", async ({ page }) => {
  await page.goto("/podcast");
  await expect(page).toHaveURL(/\/editorial\?tipo=podcast$/);
  await expect(page.getByRole("region", { name: /^Todos os episódios/ })).toBeVisible();
});

test("an episode's page: the player, how it was made, the show notes with their sources, and the episodes beside it", async ({ page }) => {
  await page.goto(FIRST);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("O Orçamento na reta final, explicado");
  await expect(page.getByText("Podcast · Episódio 25")).toBeVisible();
  await expect(page.getByText(/Guião gerado por IA, voz sintética\. Não foi revisto por uma pessoa\./)).toBeVisible();

  // Our own mp3: nothing loads before ▶.
  const audio = page.locator("audio");
  await expect(audio).toHaveAttribute("src", "https://cdn.politicando.pt/podcast/episodes/0000-25.mp3");
  await expect(audio).toHaveAttribute("preload", "none");
  await expect(audio).toHaveAttribute("controls", "");

  await expect(page.getByRole("link", { name: /Ouvir no Spotify/ })).toHaveAttribute(
    "href",
    "https://open.spotify.com/show/6qMcWa60jvf3CqsSZtzPtT",
  );
  await expect(page.getByRole("link", { name: /Subscrever \(RSS\)/ })).toHaveAttribute("href", "https://api.politicando.pt/podcast.xml");

  // The show notes: their links open in a new tab; a script and a script link never get through.
  const notes = page.getByRole("region", { name: "Sobre este episódio" });
  const source = notes.getByRole("link", { name: /Assembleia da República/ });
  await expect(source).toHaveAttribute("href", "https://www.parlamento.pt/");
  await expect(source).toHaveAttribute("target", "_blank");
  await expect(source).toHaveAttribute("rel", /noopener/);
  await expect(notes).toContainText("ligação estranha");
  await expect(notes.getByRole("link", { name: /ligação estranha/ })).toHaveCount(0);
  await expect(notes).not.toContainText("alert(1)");
  expect(await page.locator("main script:not([type='application/ld+json'])").count()).toBe(0);

  // For search engines and link previews.
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://politicando.pt" + FIRST);
  await expect(page.locator('meta[property="og:audio"]')).toHaveAttribute(
    "content",
    "https://cdn.politicando.pt/podcast/episodes/0000-25.mp3",
  );
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /^O Orçamento na reta final, explicado\./);
  const data = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(data.some((text) => text.includes('"@type":"PodcastEpisode"'))).toBe(true);
  await noSeriousA11yIssues(page);

  // The newest has only an older one beside it; the next one has both.
  const around = page.getByRole("navigation", { name: "Outros episódios" });
  await expect(around.getByRole("link", { name: /Episódio seguinte/ })).toHaveCount(0);
  await around.getByRole("link", { name: /Episódio anterior/ }).click();
  await expect(page).toHaveURL(/\/podcast\/2026-12-13-a-semana-no-parlamento-comeca-com-a-saude$/);
  await expect(page.getByRole("navigation", { name: "Outros episódios" }).getByRole("link", { name: /Episódio seguinte/ })).toHaveAttribute(
    "href",
    FIRST,
  );
  await page.getByRole("link", { name: "Todos os episódios" }).click();
  await expect(page).toHaveURL(/\/editorial\?tipo=podcast$/);
});

test("an episode that doesn't exist is the normal not-found page", async ({ page }) => {
  const response = await page.goto("/podcast/2020-01-01-nao-existe");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Página não encontrada" })).toBeVisible();
});

test("the podcast box on the home page opens every episode, while its player stays a player", async ({ page, isMobile }) => {
  await page.goto("/");
  const box = page.getByRole("region", { name: /^O dia de ontem na política/ }).filter({ visible: true });
  if (isMobile) await box.scrollIntoViewIfNeeded();
  await expect(box.getByRole("link", { name: /^O dia de ontem na política/ })).toHaveAttribute("href", "/editorial?tipo=podcast");
  // ▶ is above the box's link: it plays, it doesn't navigate.
  await page.route(/open\.spotify\.com/, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<p>leitor</p>" }));
  await box.getByRole("button", { name: /^Ouvir aqui/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(box.locator("iframe")).toHaveCount(1);
  await noSeriousA11yIssues(page);
});
