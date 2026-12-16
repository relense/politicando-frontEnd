import { expect, test } from "@playwright/test";
import { noSeriousA11yIssues } from "./helpers";

const PM = "/governo/00000000000000000000000000000001";

test("the Government page explains itself: how a government is born, each tier by its people, what each ministry and member does", async ({
  page,
}) => {
  await page.goto("/governo");
  await expect(page.getByRole("heading", { level: 1, name: "Quem governa" })).toBeVisible();
  const born = page.getByRole("region", { name: /Como nasce um governo/ });
  await expect(born.getByRole("listitem")).toHaveCount(4);
  await expect(born).toContainText("E como cai?");

  // Each tier is explained where its people are, not in a block of its own: the people come right after «Como nasce».
  await expect(page.getByRole("region", { name: /Quem é quem/ })).toHaveCount(0);
  // Each note says which post it explains, not a loose «Quem é».
  const tiers = page.getByRole("note", { name: /^O que faz: / });
  await expect(tiers).toHaveCount(3);
  await expect(page.locator("main")).not.toContainText("Quem é ");
  const pm = page.getByRole("note", { name: "O que faz: Primeiro-Ministro" });
  await expect(pm).toContainText(/^Primeiro-Ministro\s*Chefia a equipa/);
  await expect(pm).toContainText("O treinador");
  await expect(page.getByRole("note", { name: "O que faz: Ministros" })).toContainText(/^Ministros\s*Cada um manda numa área/);
  await expect(page.getByRole("note", { name: "O que faz: Secretários de Estado" })).toContainText(
    /^Secretários de Estado\s*Ajudam um ministro/,
  );
  const headings = await page.locator("main").getByRole("heading", { level: 2 }).allTextContents();
  expect(headings.findIndex((h) => h.startsWith("Como nasce um governo"))).toBe(0);
  expect(headings.findIndex((h) => h.startsWith("Ministérios"))).toBe(1);
  // The Prime Minister's note sits right below their card.
  const pmNote = await pm.boundingBox();
  const pmCard = await page.getByRole("button", { name: /Primeiro-Ministro.*Henrique Valadares/ }).boundingBox();
  expect(pmNote!.y).toBeGreaterThan(pmCard!.y + pmCard!.height);
  expect(pmNote!.y - (pmCard!.y + pmCard!.height)).toBeLessThan(40);
  await expect(page.getByRole("link", { name: "O que faz o Primeiro-Ministro? →" })).toHaveAttribute(
    "href",
    "/governo/cargos/primeiro-ministro",
  );

  // Each ministry says what it deals with; the note says AI wrote it, from the law.
  const ministries = page.getByRole("list", { name: "Ministérios" });
  await expect(ministries.getByRole("button", { name: /Finanças/ })).toContainText("Trata de assuntos de exemplo da área Finanças.");
  await expect(page.getByText(/«Trata de» e «O que faz»: texto gerado por IA a partir da lei orgânica/)).toBeVisible();
  await expect(page.getByText("A ordem oficial de precedência", { exact: false })).toBeVisible();

  // The table has what each one does, and searches it.
  const members = page.getByRole("region", { name: "Todos os membros do Governo" });
  await members.getByRole("searchbox").fill("Resumo fictício do que faz: Ministra das Finanças");
  await expect(members.getByRole("row")).toHaveCount(2);
  await noSeriousA11yIssues(page);
});

test("the side card: «O cargo» says what the post does, «A pessoa» who they are", async ({ page }) => {
  await page.goto("/governo");
  await page
    .getByRole("list", { name: "Ministérios" })
    .getByRole("button", { name: /Finanças/ })
    .click();
  const card = page.getByRole("region", { name: "Teresa Monforte" });
  await expect(card.getByRole("tab", { name: "O cargo" })).toHaveAttribute("aria-selected", "true");
  const role = card.getByRole("tabpanel");
  await expect(role).toContainText("Em poucas palavras");
  await expect(role).toContainText("Explicação fictícia, numa frase, do cargo de Ministra das Finanças.");
  await expect(role).toContainText("Primeira tarefa.");
  await expect(role).toContainText("Responde a");
  await expect(role).toContainText("Texto gerado por IA. Fonte: Decreto-Lei n.º 0-A/2025");
  await card.getByRole("tab", { name: "A pessoa" }).click();
  await expect(card.getByRole("tabpanel")).toContainText("é uma pessoa fictícia");
  await noSeriousA11yIssues(page);
});

test("a member's page: in one sentence, what the post does, where it fits, what they did, and quick questions", async ({ page }) => {
  await page.goto(PM);
  await expect(page.getByText("Numa frase", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "O que faz este cargo" })).toBeVisible();
  const fit = page.locator("#onde-encaixa");
  await expect(fit).toContainText("Os ministros");
  await expect(fit.getByRole("link", { name: /Teresa Monforte/ })).toBeVisible();
  await expect(fit).toContainText("O que cada um faz: texto gerado por IA a partir da lei orgânica do Governo.");
  const practice = page.locator("#na-pratica");
  await expect(practice.getByRole("listitem")).toHaveCount(2);
  await expect(practice.getByRole("link", { name: /portugal\.gov\.pt/ }).first()).toHaveAttribute("href", /^https:\/\/portugal\.gov\.pt\//);
  await expect(practice).toContainText("Resumos gerados por IA a partir de portugal.gov.pt.");
  const questions = page.getByRole("region", { name: "Perguntas rápidas" });
  await expect(questions).toContainText("Foi eleito para este cargo?");
  await page.getByRole("link", { name: /O que faz o Primeiro-Ministro\?/ }).click();
  await expect(page).toHaveURL(/\/governo\/cargos\/primeiro-ministro$/);
  await noSeriousA11yIssues(page);
});

test("a secretary of state's page: the post explained from their delegation order, no «de Estado» note", async ({ page }) => {
  await page.goto("/governo");
  const members = page.getByRole("region", { name: "Todos os membros do Governo" });
  await members.getByRole("button", { name: /^Secretários de Estado/ }).click();
  await members.getByRole("link", { name: /Rui Albergaria/ }).click();
  await expect(page).toHaveURL(/\/governo\/[0-9a-f]{32}$/);
  await expect(page.getByText("Numa frase", { exact: true })).toBeVisible();
  const post = page.locator("#o-cargo");
  await expect(post).toContainText("Texto gerado por IA. Fonte: Despacho n.º");
  await expect(post.getByRole("link", { name: /Despacho n\.º/ })).toHaveAttribute("href", /^https:\/\/diariodarepublica\.pt\//);
  await expect(post).not.toContainText("Porquê");
  await noSeriousA11yIssues(page);
});

test("a minister's team: their secretaries' lines say they come from the delegation orders too", async ({ page }) => {
  await page.goto("/governo");
  await page
    .getByRole("list", { name: "Ministérios" })
    .getByRole("button", { name: /Finanças/ })
    .click();
  await page.getByRole("region", { name: "Teresa Monforte" }).getByRole("link", { name: "Abrir página completa" }).click();
  await expect(page.locator("#onde-encaixa")).toContainText(
    "O que cada um faz: texto gerado por IA a partir da lei orgânica do Governo e dos despachos de delegação de competências.",
  );
});

test("a secretary of state with no delegation order found yet shows where they fit and nothing empty", async ({ page }) => {
  await page.goto("/governo");
  const members = page.getByRole("region", { name: "Todos os membros do Governo" });
  await members.getByRole("button", { name: /^Secretários de Estado/ }).click();
  await members.getByRole("link", { name: /Carla Meireles/ }).click();
  await expect(page).toHaveURL(/\/governo\/[0-9a-f]{32}$/);
  await expect(page.getByText("Numa frase", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "O que faz este cargo" })).toHaveCount(0);
  await expect(page.locator("#onde-encaixa")).toContainText("Responde a");
  await expect(page.getByRole("region", { name: "Perguntas rápidas" })).not.toContainText("O que é um secretário de Estado?");
  await noSeriousA11yIssues(page);
});

test("«O que faz o Primeiro-Ministro?»: in 30 seconds, the common idea, what it can and can't do, and not to confuse", async ({ page }) => {
  await page.goto("/governo/cargos/primeiro-ministro");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("O que faz o Primeiro-Ministro?");
  await expect(page.getByRole("link", { name: /Quem é agora.*Henrique Valadares/ })).toHaveAttribute("href", PM);
  await expect(page.getByRole("region", { name: "Em 30 segundos" }).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("list", { name: "Pode", exact: true }).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("list", { name: "Não pode" }).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("table")).toContainText("Presidente da Assembleia");
  await expect(page.getByText(/Texto gerado por IA a partir da Constituição da República Portuguesa\. Fonte: Constituição/)).toBeVisible();
  await noSeriousA11yIssues(page);
});
