import { expect, type Locator, test } from "@playwright/test";
import { FEATURES } from "../lib/features";
import { noSeriousA11yIssues } from "./helpers";

const textOf = async (locator: Locator) => ((await locator.textContent()) ?? "").replace(/\s+/g, " ").trim();
const htmlText = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

test("the deputies and a party's votes are in the page's HTML, not loaded after", async ({ request }) => {
  const parliament = await (await request.get("/parlamento")).text();
  expect(parliament.match(/href="\/deputados\/\d+"/g)?.length ?? 0).toBeGreaterThan(10);
  const party = await (await request.get("/partido/ps?ver=votacoes")).text();
  expect(htmlText(party)).not.toContain("A carregar votações");
  expect(party).toMatch(/href="\/iniciativas\/\d+"/);
});

test("the parliament page lists every deputy by party, folded away", async ({ page }) => {
  await page.goto("/parlamento");
  const list = page.locator("details", { hasText: /Lista dos \d+ deputados, por partido/ });
  await list.locator("summary").click();
  await expect(list.getByRole("link").first()).toHaveAttribute("href", /^\/deputados\/\d+$/);
  await noSeriousA11yIssues(page);
});

test("a newsroom post says AI wrote it, next to the text; a signed one doesn't", async ({ page }) => {
  await page.goto("/editorial/como-se-faz-uma-lei");
  await expect(page.locator("header").getByText("Texto gerado por inteligência artificial. Não foi revisto por uma pessoa.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Como usamos IA" })).toHaveAttribute("href", "/sobre#inteligencia-artificial");
  await noSeriousA11yIssues(page);
  await page.goto("/editorial/o-que-muda-no-orcamento");
  await expect(page.getByText(/gerado por inteligência artificial/i)).toHaveCount(0);
});

test("Sobre explains where AI is used and how the news are picked", async ({ page }) => {
  await page.goto("/sobre");
  await expect(page.getByRole("heading", { name: "Onde usamos inteligência artificial" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Como escolhemos e agrupamos as notícias" })).toBeVisible();
  await expect(page.getByRole("link", { name: "página das previsões" })).toHaveAttribute("href", "/previsoes");
});

test("the article page has the story's Importa and follow boxes once", async ({ page }) => {
  test.skip(!FEATURES.stories, "Stories are switched off in lib/features.ts.");
  await page.goto("/article/100");
  // The box's heading once (the button inside it is also called «Seguir esta história»).
  await expect(page.getByRole("heading", { name: "Seguir esta história" })).toHaveCount(1);
  expect((await textOf(page.locator("main"))).match(/dizem que importa|diz que importa|a dizer que importa/g) ?? []).toHaveLength(1);
  await expect(page.locator("#importa")).toHaveCount(1);
  await expect(page.locator("#importa-topo")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Seguir esta história" })).toBeVisible();
});

test("a deputy page never claims a deputy never broke ranks", async ({ page }) => {
  await page.goto("/deputados/1100");
  await expect(page.locator("main")).not.toContainText("nunca votou diferente da bancada");
});
