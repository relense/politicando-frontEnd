import { expect, test } from "@playwright/test";
import { noSeriousA11yIssues } from "./helpers";

// One search across the site: the box beside the news on wide screens, the icon in the top bar elsewhere, and /procurar.
test("search the site: from the box or the icon to /procurar, results grouped by section, each a link", async ({ page, isMobile }) => {
  await page.goto("/");
  if (isMobile) {
    await page.getByRole("link", { name: "Procurar no Politicando" }).click();
    await expect(page).toHaveURL(/\/procurar$/);
    await expect(page.getByRole("heading", { level: 1, name: "Procurar" })).toBeVisible();
  } else {
    const box = page.getByRole("complementary", { name: "Ao lado das notícias" }).getByRole("search", { name: "Procurar no Politicando" });
    await box.getByRole("searchbox").fill("Águeda");
    await box.getByRole("searchbox").press("Enter");
    await expect(page).toHaveURL(/\/procurar\?q=%C3%81gueda/);
  }
  await page.goto("/procurar?q=agueda");
  await expect(page.getByRole("searchbox", { name: "Procurar no Politicando" })).toHaveValue("agueda");
  const places = page.getByRole("region", { name: "Sítios" });
  await expect(places.getByRole("link", { name: /^Águeda/ }).first()).toHaveAttribute("href", "/sitios/LOCAL-010100");
  await expect(places).toContainText("Município · distrito de Aveiro");
  await noSeriousA11yIssues(page);

  // A mayor by name, under Pessoas.
  await page.goto("/procurar?q=marta%20quintela");
  await expect(page.getByRole("region", { name: "Pessoas" }).getByRole("link", { name: /Marta Quintela/ })).toHaveAttribute(
    "href",
    "/autarcas/marta-quintela",
  );

  // Too short, and nothing found.
  await page.goto("/procurar?q=ab");
  await expect(page.getByText("Escreve pelo menos 3 letras.")).toBeVisible();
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
