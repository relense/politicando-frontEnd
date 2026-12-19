import { expect, type Locator, test } from "@playwright/test";
import { noSeriousA11yIssues } from "./helpers";

/** What a copy, a text-only view or a search snippet gets: the element's text, spaces made plain. */
const textOf = async (locator: Locator) => ((await locator.textContent()) ?? "").replace(/\s+/g, " ").trim();

test("contracts page: counter, procedures, rankings, search and more", async ({ page }) => {
  await page.goto("/contratos");
  await expect(page.getByRole("heading", { level: 1, name: "Contratos públicos" })).toBeVisible();
  const counter = page.getByRole("region", { name: /Ajustes diretos desde/ });
  await expect(counter).toContainText(/contratos por ajuste direto · [\d,]+% desde \d{4}/);
  await expect(counter).not.toContainText("sem concorrência aberta");
  await expect(page.getByRole("list", { name: "Procedimentos" }).getByRole("listitem")).toHaveCount(6);
  // Each value once in the page's text, its parts apart: no "1 371 8951 371 895", no count twice, no "1 1".
  expect(await textOf(counter.locator(":scope > div > div").nth(1))).toMatch(
    /^Ajustes diretos \d{1,3}( \d{3})* contratos por ajuste direto · [\d,]+% desde \d{4}$/,
  );
  expect(await textOf(counter.locator(":scope > div > div").nth(2))).toMatch(
    /^Em ajustes diretos [\d,]+ (mil milhões de euros|milhões de euros|euros) sem IVA · [\d,]+% do dinheiro desde \d{4}$/,
  );
  await expect(counter).toContainText("Os ajustes diretos incluem o ajuste direto simplificado");
  const procedure = await textOf(page.getByRole("list", { name: "Procedimentos" }).getByRole("listitem").first());
  expect(procedure).toMatch(/^.+ · [\d,]+% do dinheiro · \d{1,3}( \d{3})* contratos · [\d, ]+(mil M€|M€|€)( [^·]+)?$/);
  expect(procedure).not.toMatch(/€ ·/);
  expect(procedure.match(/\d[\d ]* contratos/g)).toHaveLength(1);
  const ranked = await textOf(page.getByRole("tabpanel", { name: "Entidades" }).getByRole("listitem").first());
  expect(ranked).toMatch(/^\D.* · \d{1,3}( \d{3})* contratos? · [\d, ]+(mil M€|M€|€)$/);
  // Rankings one tab at a time.
  await expect(page.getByRole("tabpanel", { name: "Entidades" })).toBeVisible();
  await page.getByRole("tab", { name: "Concelhos" }).click();
  await expect(page.getByText(/Lisboa e Porto aparecem à frente/)).toBeVisible();

  // Ajustes diretos by default, 20 per page, then more.
  const list = page.getByRole("list", { name: "Contratos", exact: true });
  await expect(list.getByRole("listitem")).toHaveCount(12);
  await expect(page.getByRole("button", { name: "Mostrar mais" })).toHaveCount(0);

  // Hostile text in a contract's object is shown as text.
  await page.getByRole("combobox", { name: "Procedimento" }).selectOption("todos");
  await page.getByRole("button", { name: "Procurar" }).click();
  await expect(page).toHaveURL(/tipo=todos/);
  await expect(list.getByRole("listitem")).toHaveCount(20);
  await expect(page.getByRole("link", { name: "<b>Aquisição</b> de serviços de limpeza" })).toBeVisible();
  await page.getByRole("button", { name: "Mostrar mais" }).click();
  await expect(page.getByRole("list", { name: "Mais contratos" }).getByRole("listitem")).toHaveCount(10);
  await expect(page.getByText("Não há mais contratos com estes filtros.")).toBeVisible();

  await page.getByLabel("O que foi comprado").fill("software");
  await page.getByRole("button", { name: "Procurar" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(6);
  await expect(list).not.toContainText("ESCOLARES");
  await noSeriousA11yIssues(page);
});

test("contracts in one place, from the municipality ranking", async ({ page }) => {
  await page.goto("/contratos");
  await page.getByRole("tab", { name: "Concelhos" }).click();
  await page.getByRole("link", { name: "Sintra" }).first().click();
  await expect(page).toHaveURL(/local=LOCAL-111100/);
  await expect(page.getByRole("heading", { level: 1, name: "Contratos públicos em Sintra" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ver o país todo" })).toBeVisible();
});

test("slow rankings don't hold up the contracts page, and hide when they fail", async ({ page }) => {
  // Águeda's rankings take 8 s and then answer busy (the mock): the rest of the page shows long before.
  await page.goto("/contratos?local=LOCAL-010100", { waitUntil: "commit" });
  await expect(page.getByRole("heading", { level: 1, name: "Contratos públicos em Águeda" })).toBeVisible({ timeout: 4_000 });
  await expect(page.getByRole("list", { name: "Procedimentos" })).toBeVisible({ timeout: 4_000 });
  await expect(page.getByRole("heading", { name: "Procurar contratos" })).toBeVisible({ timeout: 4_000 });
  await expect(page.getByRole("heading", { name: "Quem contrata e quem recebe" })).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole("tab", { name: "Entidades" })).toHaveCount(0);
  await noSeriousA11yIssues(page);
});

test("a contract and the body that awarded it", async ({ page }) => {
  await page.goto("/contratos?tipo=todos");
  await page.getByRole("link", { name: "<b>Aquisição</b> de serviços de limpeza" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("<b>Aquisição</b> de serviços de limpeza");
  await expect(page.getByRole("heading", { name: "O que é um ajuste direto?" })).toBeVisible();
  await expect(page.getByText("Urgência imperiosa (exemplo fictício)")).toBeVisible();
  await expect(page.getByRole("link", { name: "Águeda" })).toHaveAttribute("href", "/sitios/LOCAL-010100");
  await expect(page.getByRole("link", { name: /Ver no Portal BASE/ })).toHaveAttribute("href", /base\.gov\.pt/);
  await noSeriousA11yIssues(page);

  await page.getByRole("link", { name: "Município de Vale Formoso" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Município de Vale Formoso" })).toBeVisible();
  await expect(page.getByText("NIF 600000001")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Como comprador" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Como fornecedor" })).toHaveCount(0);
  // One side only: no tabs.
  await expect(page.getByRole("navigation", { name: "Como comprador ou fornecedor" })).toHaveCount(0);
  await noSeriousA11yIssues(page);

  await page.getByRole("link", { name: "Ver todos os contratos que adjudicou" }).click();
  await expect(page).toHaveURL(/entidade=600000001/);
  await expect(page.getByRole("list", { name: "Contratos", exact: true }).getByRole("listitem")).toHaveCount(10);
});

test("a contract page says it in plain words, its category, and similar contracts from other bodies", async ({ page }) => {
  await page.goto("/contratos/19999995");
  // In one sentence at the top: who hired whom, for what, how much and how.
  await expect(
    page.locator("header p", { hasText: /^.+ contratou .+ para «.+», por .+ sem IVA, (por|através de|ao abrigo de|em) .+\.$/ }),
  ).toBeVisible();
  await expect(page.getByText(/Serviços de fornecimento de refeições para escolas/)).toBeVisible();
  await expect(page.getByText("55524000-9")).toBeVisible();
  // The plain category and the official description apart; the price and «sem IVA» apart.
  expect(await textOf(page.locator("dd", { hasText: "55524000-9" }))).toMatch(/^.+ · .+ 55524000-9$/);
  expect(await textOf(page.locator("header p.text-3xl"))).toMatch(/€ sem IVA$/);
  // How long, and the price spread over the years, said to be approximate.
  await expect(page.locator("header p", { hasText: /, por 3 anos\.$/ })).toBeVisible();
  await expect(page.getByText(/^≈ .+\/ano \(valor aproximado\)$/)).toBeVisible();
  // Similar: the same kind of purchase and a similar value; at most 2 from the same buyer.
  const similar = page.getByRole("region", { name: "Contratos parecidos" });
  await expect(similar.getByText("Mesmo tipo de compra e valor semelhante.")).toBeVisible();
  await expect(similar.getByRole("listitem").first()).toBeVisible();
  expect(
    await similar.getByRole("listitem").filter({ hasText: "Serviços Municipalizados de Água de Serra Alta" }).count(),
  ).toBeLessThanOrEqual(2);
  await noSeriousA11yIssues(page);
});

test("similar contracts: when none is of a similar value, the closest, said not to be similar", async ({ page }) => {
  await page.goto("/contratos/19999971");
  const similar = page.getByRole("region", { name: "Contratos parecidos" });
  await expect(similar.getByText("Não há contratos de valor semelhante com este código. Estes são os mais próximos.")).toBeVisible();
  // The subtitle names the kind of purchase only, not a similar value.
  await expect(similar.getByText(/^(Mesmo tipo de compra|Mesma categoria)\.$/)).toBeVisible();
  await expect(similar.getByRole("listitem").first()).toBeVisible();
});

test("a contract with two suppliers says it was a consortium, and how its value counts", async ({ page }) => {
  await page.goto("/contratos/19999988");
  await expect(page.locator("header p", { hasText: /^.+ contratou em consórcio .+ e .+ para «.+», .+, por 30 dias\.$/ })).toBeVisible();
  await expect(page.getByText("Em consórcio", { exact: true })).toBeVisible();
  await expect(page.getByText(/O BASE não publica a divisão do valor; nas páginas de cada empresa conta o valor total\./)).toBeVisible();
  // The plain category is always shown first.
  await expect(page.getByText("Software e licenças", { exact: true })).toBeVisible();
  await noSeriousA11yIssues(page);
});

test("an entity page says contracted value, not payments, with the update date and the right partners", async ({ page }) => {
  await page.goto("/contratos/entidade/600000001");
  // BASE publishes the price each contract was signed for, not what was paid.
  await expect(page.locator("dt", { hasText: "Valor contratado" })).toBeVisible();
  // The figures' labels; "Adjudicado a" on each contract says who won it, and stays.
  await expect(page.locator("dt", { hasText: /^(Adjudicado|Recebido)$/ })).toHaveCount(0);
  await expect(page.locator("p", { hasText: /não são pagamentos confirmados/ })).toBeVisible();
  await expect(page.getByText(/atualizado a 15-11-2026/)).toBeVisible();
  // A buyer's partners are its suppliers.
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /principais fornecedores/);
  await page.goto("/contratos/entidade/500000011");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /principais clientes/);
});

test("an entity page explains its figures: summary, direct awards' value, what and how, consortia", async ({ page }) => {
  await page.goto("/contratos/entidade/600000001");
  const summary = page.getByRole("region", { name: "Em resumo" });
  // Since when, and the value by direct award first, set beside the national value.
  await expect(summary.getByText(/^Desde 2025, celebrou \d+ contratos públicos/)).toBeVisible();
  await expect(summary).toContainText(
    /[\d,]+% do valor contratado foi por ajuste direto \([\d,]+% dos contratos\), (acima da|abaixo da|em linha com a) média nacional de [\d,]+% do valor\./,
  );
  await expect(page.locator("dd", { hasText: /^2025–2026$/ })).toBeVisible();
  // A figure's parts apart in the page's text, and the glossary's closed explanation not in it.
  expect(await textOf(page.locator("dl > div").first())).toMatch(/^Contratos \d{1,3}( \d{3})* 2025–2026$/);
  expect(await textOf(page.locator("p", { hasText: "Pouca ou nenhuma concorrência" }))).toMatch(/dos contratos\. Média nacional: /);
  const row = await textOf(page.getByRole("heading", { name: "Principais fornecedores" }).locator("..").getByRole("listitem").first());
  expect(row).toMatch(/^\D.* · .+€ · \d{1,3}( \d{3})* contratos?( · .+)?$/);
  // How many by direct award, and how much of the value.
  await expect(page.getByText(/% dos contratos · .+ \([\d,]+% do valor\)/)).toBeVisible();
  await expect(page.getByText(/^Média nacional de ajustes diretos: [\d,]+% dos contratos · [\d,]+% do valor$/)).toBeVisible();
  // The card counts the simplified ones too, and says so; and the overview's wider group, beside the national one.
  await expect(page.getByText("Inclui ajuste direto simplificado.")).toBeVisible();
  await expect(
    page.getByText(
      /^Pouca ou nenhuma concorrência \(ajuste direto, simplificado ou consulta prévia\): [\d,]+% do valor · [\d,]+% dos contratos\./,
    ),
  ).toBeVisible();
  await expect(page.getByText(/^Média nacional: [\d,]+% do valor · [\d,]+% dos contratos$/)).toBeVisible();
  // What it bought, by value, contracts without a CPV shown as such; and by procedure.
  const what = page.getByRole("region", { name: "O que comprou" });
  await expect(what.getByRole("listitem").first()).toContainText(/\d+%/);
  await expect(what).toContainText("Sem classificação");
  await expect(page.getByRole("region", { name: "Como contratou" }).getByRole("listitem").first()).toContainText(/contrato/);
  // The top partners, without payment wording (the figures are contract prices).
  await expect(page.getByRole("heading", { name: "Principais fornecedores" })).toBeVisible();
  // Each one's share of what this body bought.
  await expect(page.getByRole("heading", { name: "Principais fornecedores" }).locator("..").getByRole("listitem").first()).toContainText(
    /\d+ contratos? · (<1|\d+)% do total comprado/,
  );
  await expect(page.getByText(/mais (lhe )?pagou/)).toHaveCount(0);
  // Year by year, the year still running marked as such.
  const years = page.getByRole("region", { name: "Ao longo do tempo" });
  await expect(years.getByRole("listitem")).toHaveCount(2);
  await expect(years.getByRole("listitem").last()).toContainText(String(new Date().getFullYear()));
  await expect(years.getByRole("listitem").last()).toContainText("até agora");
  // A contract with two suppliers counts in full for each, and says so.
  // With a «?» on "em consórcio" (its text in the line until opened).
  const consortium = page.locator("p", { hasText: /^Inclui 1 contrato em consórcio/ });
  await expect(consortium).toBeVisible();
  await expect(consortium).toContainText(/\(.+€\)\.$/);
  await expect(consortium.getByRole("button", { name: "em consórcio" })).toBeVisible();
  await expect(page.locator("p", { hasText: /^Os números mostram/ })).toContainText(/cada empresa conta com o valor total do contrato/);
  await expect(page.getByText("Em consórcio", { exact: true }).first()).toBeVisible();
  await noSeriousA11yIssues(page);
});

test("a private individual has no page, not even by typing the NIF", async ({ page }) => {
  const response = await page.goto("/contratos/entidade/200000017");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("Rui Exemplo Fictício")).toHaveCount(0);
});

// Cloudflare keeps a company's page a day (lib/edgeCache.ts): a calm 200 «busy» page would be kept that long. A 500 never
// is, and Cloudflare serves its last good copy instead; without one, the reader sees the error page's «try again».
test("a company's page answers 500 when the API is too busy to answer, which Cloudflare never keeps", async ({ page }) => {
  const response = await page.goto("/contratos/entidade/500000099");
  expect(response?.status()).toBe(500);
  await expect(page.getByText("Não foi possível carregar esta página")).toBeVisible();
  await expect(page.getByText("Tenta novamente daqui a pouco.")).toBeVisible();
  await noSeriousA11yIssues(page);
});

test("a dotted word explains itself, with a tap on a phone", async ({ page, isMobile }) => {
  const press = (locator: Locator) => (isMobile ? locator.tap() : locator.click());
  await page.goto("/contratos/entidade/600000001");
  const button = page.getByRole("button", { name: "Valor contratado" });
  await press(button);
  await expect(page.getByRole("tooltip").filter({ hasText: /não são pagamentos confirmados/ })).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  // The procedures' explanations are the API's, the same as on the contract pages.
  await press(page.getByRole("button", { name: "Consulta prévia" }));
  await expect(page.getByRole("tooltip").filter({ hasText: /pelo menos três empresas/ })).toBeVisible();
  // No sideways scroll on a phone with an explanation open.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await noSeriousA11yIssues(page);
});

test("a name BASE publishes in capitals is shown for reading, with the published name in small print", async ({ page }) => {
  await page.goto("/contratos/entidade/600000003");
  await expect(page.getByRole("heading", { level: 1, name: "Serviços Municipalizados de Água de Serra Alta" })).toBeVisible();
  await expect(page.getByText("Nome no BASE: SERVICOS MUNICIPALIZADOS DE AGUA DE SERRA ALTA")).toBeVisible();
  await noSeriousA11yIssues(page);
});

test("an entity that buys and sells: tabs, opening on the side with more value", async ({ page }) => {
  await page.goto("/contratos/entidade/600000004");
  const tabs = page.getByRole("navigation", { name: "Como comprador ou fornecedor" });
  await expect(tabs.getByRole("link", { name: "Como fornecedor" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 2, name: "Como fornecedor" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Como comprador" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Ver todos os contratos que ganhou" })).toBeVisible();
  await noSeriousA11yIssues(page);

  await tabs.getByRole("link", { name: "Como comprador" }).click();
  await expect(page).toHaveURL(/\/contratos\/entidade\/600000004\?lado=comprador$/);
  await expect(tabs.getByRole("link", { name: "Como comprador" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 2, name: "Como comprador" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver todos os contratos que adjudicou" })).toBeVisible();
  // The title, description and canonical address follow the tab: the side shown by default has the bare address.
  await expect(page).toHaveTitle(/contratos públicos como comprador/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /adjudicados .*principais fornecedores/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/contratos\/entidade\/600000004\?lado=comprador$/);
  await page.goto("/contratos/entidade/600000004");
  await expect(page).toHaveTitle(/contratos públicos como fornecedor/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/contratos\/entidade\/600000004$/);
});

test("a supplier without a NIF is not linked, and unknown contracts and NIFs are 404s", async ({ page }) => {
  await page.goto("/contratos?tipo=todos");
  await expect(page.getByRole("list", { name: "Contratos", exact: true }).getByText("Joana Exemplo").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Joana Exemplo" })).toHaveCount(0);
  // A private individual keeps their row in the ranking (the API sends key "" and person: true), with no link.
  await page.getByRole("tab", { name: "Empresas" }).click();
  await expect(page.getByRole("tabpanel", { name: "Empresas" }).getByText("Joana Exemplo")).toBeVisible();

  for (const path of ["/contratos/999", "/contratos/abc", "/contratos/entidade/123456789", "/contratos/entidade/abc"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
  }
});
