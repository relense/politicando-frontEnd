import { expect, test } from "@playwright/test";
import { noSeriousA11yIssues } from "./helpers";

// One search across the site: /procurar, reached from the header's palette («Ver todos os resultados»; e2e/searchPalette.spec.ts).
test("search the site on /procurar: results grouped by section, each a link", async ({ page }) => {
  await page.goto("/procurar");
  await expect(page.getByRole("heading", { level: 1, name: "Procurar" })).toBeVisible();
  const box = page.getByRole("search", { name: "Procurar no Politicando" });
  await box.getByRole("searchbox").fill("Águeda");
  await box.getByRole("searchbox").press("Enter");
  await expect(page).toHaveURL(/\/procurar\?q=%C3%81gueda/);
  await page.goto("/procurar?q=agueda");
  await expect(page.getByRole("searchbox", { name: "Procurar no Politicando" })).toHaveValue("agueda");
  const places = page.getByRole("region", { name: "Sítios" });
  await expect(places.getByRole("link", { name: /^Águeda/ }).first()).toHaveAttribute("href", "/sitios/LOCAL-010100");
  await expect(places).toContainText("Município · distrito de Aveiro");
  await noSeriousA11yIssues(page);

  // A mayor by name, under Pessoas.
  await page.goto("/procurar?q=marta%20quintela");
  // (The mock Government also has a Marta Quintela: both are listed.)
  await expect(page.getByRole("region", { name: "Pessoas" }).locator('a[href="/autarcas/marta-quintela"]')).toContainText("Marta Quintela");

  // Too short, and nothing found.
  await page.goto("/procurar?q=a");
  await expect(page.getByText("Escreve pelo menos 2 letras.")).toBeVisible();
  await page.goto("/procurar?q=zzzqqqxx");
  await expect(page.getByText("Nada encontrado para «zzzqqqxx».")).toBeVisible();
});

test("search: more people load into the same list, so nobody looks missing", async ({ page }) => {
  // 15 people elected locally match "lacerda" in the mock API, 10 per page: the second page comes from the browser.
  await page.goto("/procurar?q=lacerda");
  const people = page.getByRole("region", { name: "Pessoas" });
  await expect(people.getByRole("listitem")).toHaveCount(5);
  const more = people.getByRole("button", { name: "Ver mais pessoas (15)" });
  await more.click();
  await expect(people.getByRole("listitem")).toHaveCount(15);
  await expect(people.getByRole("status")).toHaveText("A mostrar 15 de 15 pessoas.");
  // Everyone is shown: no button left.
  await expect(more).toHaveCount(0);
  await noSeriousA11yIssues(page);
});

test("search: a page of people that fails to load says so, and the button stays", async ({ page }) => {
  await page.goto("/procurar?q=lacerda");
  await page.route("**/local-officials/search?*cursor=*", (route) => route.fulfill({ status: 500, body: "{}" }));
  const people = page.getByRole("region", { name: "Pessoas" });
  await people.getByRole("button", { name: "Ver mais pessoas (15)" }).click();
  await expect(people.getByRole("alert")).toHaveText("Não foi possível carregar mais pessoas. Tenta outra vez.");
  await expect(people.getByRole("button", { name: "Ver mais pessoas (15)" })).toBeVisible();
  // What was there stays.
  await expect(people.getByRole("listitem")).toHaveCount(10);
});
