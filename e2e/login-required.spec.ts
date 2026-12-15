import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { gotoReady, noSeriousA11yIssues } from "./helpers";

// Taking part needs an account: asked before, finished after logging in.

// The mock reader (mocks/accountFixtures.ts): a fictional name and a test-only password.
const READER = { username: "leitora_de_teste", password: "palavra-passe-de-teste" };

/** On /entrar, wherever the reader came from. */
async function fillLogin(page: Page) {
  await page.getByLabel("Nome", { exact: true }).fill(READER.username);
  await page.getByLabel("Palavra-passe", { exact: true }).fill(READER.password);
  await page.getByRole("checkbox", { name: /Não sou um robô/ }).check();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

test("without an account, the comment is written first, kept while logging in, and published on the way back", async ({
  page,
}, testInfo) => {
  const unique = `Comentário escrito antes de entrar (${testInfo.project.name}) ${Date.now()}`;
  await page.goto("/article/97");
  await page.getByRole("button", { name: "Junta-te à conversa…" }).click();
  const form = page.locator("main form").first();
  // No name, no captcha and no "Publicar": the bar says what's missing.
  await expect(form).toContainText("Falta só entrar.");
  await expect(form.getByRole("textbox", { name: "Nome (opcional)" })).toHaveCount(0);
  await expect(form.getByRole("button", { name: "Publicar", exact: true })).toHaveCount(0);
  await form.getByRole("button", { name: "Criar conta e publicar" }).click();
  await expect(form.getByRole("alert")).toContainText("Escreve o teu comentário primeiro.");

  await form.getByRole("textbox", { name: "Comentário" }).fill(unique);
  await expect(form).toContainText("Rascunho guardado neste dispositivo");
  await noSeriousA11yIssues(page);
  await form.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/entrar\?depois=%2Farticle%2F97$/);
  await fillLogin(page);

  await expect(page).toHaveURL(/\/article\/97$/);
  await expect(page.getByRole("status").filter({ hasText: "O teu comentário foi publicado." })).toBeVisible();
  await expect(page.getByText(unique, { exact: true })).toBeVisible();
});

test('without an account, "Importa" asks next to the button, and counts after logging in', async ({ page }) => {
  await page.goto("/editorial?tipo=opinion");
  const row = page.locator("main article").filter({ hasText: "A maioria que não existe" });
  const importa = row.getByRole("button", { name: /dizem que «A maioria que não existe» importa/ });
  await importa.click();
  const note = page.getByRole("dialog", { name: "Diz-nos que este artigo importa" });
  await expect(note).toBeVisible();
  await expect(note).toContainText("Depois de entrares, marcamos “Importa” por ti.");
  await expect(importa).toHaveAttribute("aria-pressed", "false");
  // The note itself (the page has a badge of its own to fix).
  const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(note).toHaveCount(0);

  await importa.click();
  await note.getByRole("link", { name: /Entrar$/ }).click();
  // Back to the very page, its filter included, where the mark is finished.
  await expect(page).toHaveURL(/\/entrar\?depois=%2Feditorial%3Ftipo%3Dopinion$/);
  await fillLogin(page);
  await expect(page).toHaveURL(/\/editorial\?tipo=opinion$/);
  await expect(page.getByRole("status").filter({ hasText: "Marcaste “Importa” neste artigo." })).toBeVisible();
  await expect(importa).toHaveAttribute("aria-pressed", "true");
});

test("without an account, the forum shows the way in instead of its forms; with one, the forms", async ({ page }) => {
  await page.goto("/forum/geral/8");
  await expect(page.getByText("Entra para responder")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Resposta" })).toHaveCount(0);
  await page
    .getByRole("article", { name: /Resposta 33/ })
    .getByRole("button", { name: "Responder" })
    .click();
  await expect(page.getByRole("dialog", { name: "Escreve no fórum" })).toBeVisible();

  await page.goto("/forum/geral");
  await expect(page.getByText("Entra para abrir uma discussão")).toBeVisible();

  await page.goto("/entrar?depois=%2Fforum%2Fgeral%2F8");
  await fillLogin(page);
  await expect(page.getByRole("textbox", { name: "Resposta" })).toBeVisible();
});

test("without an account, ▲ on an idea's comment asks first, and counts after logging in", async ({ page }) => {
  await gotoReady(page, "/feedback/ideias/501");
  const vote = page.getByRole("button", { name: /^Votar no comentário de joao_p, \d+ votos$/ });
  const before = Number((await vote.getAttribute("aria-label"))!.match(/(\d+) votos/)![1]);
  await vote.click();
  const note = page.getByRole("dialog", { name: "Gostas deste comentário?" });
  await expect(note).toContainText("Depois de entrares, contamos o teu gosto.");
  await note.getByRole("link", { name: /Entrar$/ }).click();
  await fillLogin(page);
  await expect(page).toHaveURL(/\/feedback\/ideias\/501$/);
  await expect(page.getByRole("status").filter({ hasText: "O teu voto no comentário contou." })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Votaste no comentário de joao_p, \d+ votos$/ })).toBeDisabled();
  const after = Number(
    (await page.getByRole("button", { name: /^Votaste no comentário de joao_p/ }).getAttribute("aria-label"))!.match(/(\d+) votos/)![1],
  );
  expect(after).toBeGreaterThan(before);
});
