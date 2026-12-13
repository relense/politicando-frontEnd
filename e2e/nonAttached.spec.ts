import { expect, test } from "@playwright/test";
import { noSeriousA11yIssues } from "./helpers";

test("a deputy outside any group: their own grey bench in the chamber, and a card next to the parties", async ({ page }) => {
  await page.goto("/parlamento");
  const chip = page.getByRole("list", { name: "Partidos no Parlamento" }).getByRole("button", { name: /Não inscritos/ });
  await expect(chip).toContainText("1");
  await chip.click();
  await expect(page.getByText("Deputados não inscritos").first()).toBeVisible();
  await expect(page).toHaveURL(/partido=ninsc/);
  await noSeriousA11yIssues(page);

  await page.goto("/partidos");
  const card = page.getByRole("article", { name: "Não inscritos" });
  await expect(card).toContainText("1 deputado");
  await expect(card).toContainText("Sem grupo parlamentar");
  const deputy = card.getByRole("link");
  await expect(deputy).toHaveAttribute("href", /^\/deputados\/\d+$/);
  // Not a party: no party page.
  await expect(page.locator('a[href="/partido/ninsc"]')).toHaveCount(0);
  await noSeriousA11yIssues(page);
});

test("a party leader says when it was last confirmed, and a dispute over who leads shows with its source", async ({ page }) => {
  await page.goto("/partidos");
  await expect(page.getByText("Verificado a 1 de dezembro de 2026")).toBeVisible();
  await expect(page.getByRole("link", { name: /no site do partido/ })).toHaveAttribute("href", "https://partido.example/presidente");
  await expect(page.getByRole("link", { name: /nas notícias/ })).toHaveAttribute("href", "https://noticias.example/ps-reeleito");
  // Our own check of the list: the date, with nothing to link.
  await expect(page.getByText("Verificado a 10 de dezembro de 2026").first()).toBeVisible();

  await page.goto("/partido/be");
  // The leader is still shown, with the note and its source.
  await expect(page.getByText("Marta Quintela").first()).toBeVisible();
  await expect(page.getByText("A eleição desta direção foi anulada em tribunal (exemplo fictício).")).toBeVisible();
  await expect(page.getByRole("link", { name: "Fonte (abre noutra janela)" })).toHaveAttribute(
    "href",
    "https://noticias.example/direcao-anulada",
  );
  await noSeriousA11yIssues(page);
});
