import { expect, test, type Page } from "@playwright/test";
import { noSeriousA11yIssues } from "./helpers";

// The site's search from every page: the header opens a palette with results as you type (⌘K, Ctrl+K or "/" too).
const palette = (page: Page) => page.getByRole("dialog", { name: "Procurar no Politicando" });
const box = (page: Page) => palette(page).getByRole("combobox", { name: "Procurar no Politicando" });

async function openFromHeader(page: Page) {
  // The shortcut's hint is added once the page's script runs (hidden on phones): before that, the link opens /procurar.
  await expect(page.getByRole("banner").locator("kbd")).toBeAttached();
  await page
    .getByRole("banner")
    .getByRole("link", { name: /Procurar/ })
    .click();
  await expect(box(page)).toBeFocused();
}

test("from any page: results as you type, grouped, the arrows and Enter open one", async ({ page }) => {
  await page.goto("/orcamento");
  await openFromHeader(page);
  await box(page).fill("a");
  await expect(palette(page)).toContainText("Escreve pelo menos 2 letras.");
  await box(page).fill("agueda");
  const results = palette(page).getByRole("listbox", { name: "Resultados" });
  await expect(
    results
      .getByRole("group", { name: "Sítios" })
      .getByRole("option", { name: /^Águeda/ })
      .first(),
  ).toBeVisible();
  await noSeriousA11yIssues(page);
  // Nothing is chosen until the arrows move: Enter would see every result.
  await expect(results.getByRole("option", { selected: true })).toHaveCount(0);
  await box(page).press("ArrowDown");
  const first = results.getByRole("option", { selected: true });
  await expect(first).toHaveCount(1);
  const name = (await first.textContent()) ?? "";
  expect(name).toMatch(/Águeda/);
  await box(page).press("Enter");
  await expect(page).toHaveURL(/\/sitios\/LOCAL-010100$/);
  await expect(palette(page)).toBeHidden();
});

test("the shortcuts open it, Esc closes it, and '/' typed in a box stays text", async ({ page, isMobile }) => {
  test.skip(isMobile, "Keyboard shortcuts are for keyboards.");
  await page.goto("/iniciativas");
  // The shortcut's hint shows once the page's script runs, and with it the shortcuts.
  await expect(page.getByRole("banner").locator("kbd")).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(box(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(palette(page)).toBeHidden();
  await page.locator("body").press("/");
  await expect(box(page)).toBeFocused();
  await page.keyboard.press("Escape");
  const filter = page.getByRole("searchbox").first();
  await filter.fill("a/b");
  await expect(filter).toHaveValue("a/b");
  await expect(palette(page)).toBeHidden();
});

test("votes, the blog, the agenda and earlier Budgets are searched too", async ({ page }) => {
  await page.goto("/");
  await openFromHeader(page);
  const results = palette(page).getByRole("listbox", { name: "Resultados" });
  await box(page).fill("irs");
  await expect(results.getByRole("group", { name: "Votações" }).getByRole("option").first()).toContainText("Projeto de Lei n.º 394");
  await box(page).fill("propinas");
  await expect(results.getByRole("group", { name: "Orçamento do Estado" })).toContainText("OE 2026 · proposta n.º 40C");
  await box(page).fill("como se faz");
  await expect(results.getByRole("group", { name: "Blog" })).toContainText("Como se faz uma lei");
  await box(page).fill("conselho de ministros");
  await results
    .getByRole("group", { name: "Agenda" })
    .getByRole("option", { name: /Conselho de Ministros/ })
    .click();
  await expect(page).toHaveURL(/\/agenda#evento-conselho-ministros$/);
});

test("an exact number comes first, already chosen, and Enter goes there", async ({ page }) => {
  await page.goto("/");
  await openFromHeader(page);
  await box(page).fill("1260C");
  const exact = palette(page).getByRole("group", { name: "Número exato" });
  await expect(exact.getByRole("option")).toHaveCount(1);
  await expect(exact.getByRole("option")).toHaveAttribute("aria-selected", "true");
  await box(page).press("Enter");
  await expect(page).toHaveURL(/\/orcamento\/2027\/proposta\/28301$/);
});

test("«Ver todos os resultados» opens /procurar, and the search is remembered on this device only", async ({ page }) => {
  await page.goto("/partidos");
  await openFromHeader(page);
  await box(page).fill("agueda");
  await palette(page).getByRole("option", { name: "Ver todos os resultados" }).click();
  await expect(page).toHaveURL(/\/procurar\?q=agueda$/);

  await openFromHeader(page);
  const recent = palette(page).getByRole("region", { name: "Pesquisas recentes" });
  await expect(recent.getByRole("button", { name: "agueda", exact: true })).toBeVisible();
  await recent.getByRole("button", { name: "agueda", exact: true }).click();
  await expect(box(page)).toHaveValue("agueda");
  await box(page).fill("");
  await recent.getByRole("button", { name: "Remover «agueda»" }).click();
  await expect(recent).toBeHidden();
});

test("no section's own filter looks like the site's search", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("search", { name: "Procurar no Politicando" })).toHaveCount(0);
  await page.goto("/parlamento");
  await expect(page.getByRole("combobox", { name: "Filtrar deputados" })).toBeVisible();
  await page.goto("/iniciativas");
  await expect(page.getByPlaceholder("Filtrar iniciativas: título ou número…")).toBeVisible();
});

test("3 results a section; «Mostrar mais» shows more there, and the section's title opens its full list", async ({ page }) => {
  await page.goto("/orcamento");
  await openFromHeader(page);
  await box(page).fill("saúde");
  const section = palette(page).getByRole("group", { name: "Iniciativas no Parlamento" });
  const more = section.getByRole("option", { name: "Mostrar mais" });
  await expect(more).toBeVisible();
  // The 3 results and «Mostrar mais».
  await expect(section.getByRole("option")).toHaveCount(4);
  await noSeriousA11yIssues(page);
  // The keyboard reaches it too: Enter shows more without closing the search.
  await box(page).focus();
  while ((await more.getAttribute("aria-selected")) !== "true") await box(page).press("ArrowDown");
  await box(page).press("Enter");
  await expect(more).toHaveCount(0);
  await expect(palette(page)).toBeVisible();
  await expect.poll(async () => section.getByRole("option").count()).toBeGreaterThan(5);
  // Still not it: the whole list for these words, from the section's last line or its title.
  await expect(section.getByRole("option", { name: "Ver todos em Iniciativas no Parlamento" })).toBeVisible();
  // The title, for the mouse (a list box holds only options: the keyboard has the line above).
  await section.locator("a", { hasText: "Iniciativas no Parlamento" }).click();
  await expect(page).toHaveURL(/\/iniciativas\?q=sa(%C3%BA|ú)de$/);
  await expect(palette(page)).toBeHidden();
});
