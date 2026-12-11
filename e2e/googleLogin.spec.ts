import { expect, test, type Page } from "@playwright/test";
import { noSeriousA11yIssues, waitForHydration } from "./helpers";

/*
 * "Entrar com Google" (backend accounts-api.md), against the mock API (mocks/accountFixtures.ts). Google itself is never
 * called: its address is caught in the browser and answered with Google's redirect back to /conta/google. The mock's
 * code names the Google account: "<id>-<n>" (the same id logs into the same account), "sem-email…", "banida…".
 */

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v2";
const accountButton = (page: Page, username: string | RegExp) => page.getByRole("button", { name: username });

/** A Google account of this test's own: the mock keeps its state between the desktop and the mobile runs. */
const googleId = (project: string) => `g-${project}-${Date.now().toString(36)}x`;

/** Google, answering every sign-in with this code (and the state it was given), back on the site. */
async function googleAnswers(page: Page, code: string) {
  const site = new URL(page.url()).origin;
  await page.unroute("https://accounts.google.com/**");
  await page.route("https://accounts.google.com/**", async (route) => {
    const state = new URL(route.request().url()).searchParams.get("state") ?? "";
    await route.fulfill({ status: 302, headers: { location: `${site}/conta/google?code=${code}&state=${state}` } });
  });
}

/** The page's own alert (Next adds an empty one that announces route changes). */
const failure = (page: Page) => page.getByRole("alert").filter({ hasText: /\S/ });

async function pressGoogle(page: Page) {
  await waitForHydration(page);
  await page.getByRole("button", { name: "Entrar com Google" }).click();
}

test("a new reader signs up with Google, renames the account, takes the newsletter and comes back later", async ({ page }, testInfo) => {
  const id = googleId(testInfo.project.name);
  const name = `g_${testInfo.project.name.slice(0, 3)}_${Date.now().toString(36).slice(-6)}`;

  await page.goto("/criar-conta?depois=%2Fguardadas");
  await expect(page.getByRole("button", { name: "Entrar com Google" })).toBeVisible();
  // No terms box on this way in: the line says continuing accepts them.
  await expect(page.getByText("Ao continuar com Google, aceitas os")).toBeVisible();
  await noSeriousA11yIssues(page);

  await googleAnswers(page, `${id}-1`);
  await pressGoogle(page);
  await expect(page).toHaveURL(/\/conta\/google\?code=/);
  await expect(page.getByRole("heading", { level: 1, name: "Conta criada" })).toBeVisible();
  await expect(page.getByText(/A tua conta é leitor_\d{6}\./)).toBeVisible();
  const box = page.getByRole("checkbox", { name: "Quero receber a newsletter semanal" });
  await expect(box).not.toBeChecked();
  await noSeriousA11yIssues(page);

  // A taken name keeps them on the step, next to the field.
  await page.getByLabel("Nome público").fill("leitora_de_teste");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Esse nome já está a ser usado. Escolhe outro.")).toBeVisible();
  await expect(page).toHaveURL(/\/conta\/google/);

  await page.getByLabel("Nome público").fill(name);
  await box.check();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/guardadas$/);
  await expect(accountButton(page, new RegExp(name))).toBeVisible();

  // The account page: made with Google, no password yet, so the form sets the first one.
  await page.goto("/conta");
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByText("Entras com a tua conta Google.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Definir uma palavra-passe" })).toBeVisible();
  await expect(page.getByLabel("Palavra-passe atual")).toHaveCount(0);
  await expect(page.getByText("o identificador da tua conta Google")).toBeVisible();
  await noSeriousA11yIssues(page);
  await page.getByLabel("Nova palavra-passe", { exact: true }).fill("uma-frase-bem-comprida");
  await page.getByLabel("Repete a nova palavra-passe").fill("uma-frase-bem-comprida");
  await page.getByRole("button", { name: "Definir a palavra-passe" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Palavra-passe definida." })).toBeVisible();
  // Now it has one: changing it asks for the current one.
  await expect(page.getByRole("heading", { level: 2, name: "Mudar a palavra-passe" })).toBeVisible();
  await expect(page.getByLabel("Palavra-passe atual")).toBeVisible();

  // Logged out, the same Google account comes straight back, without the welcome step.
  await page.context().clearCookies();
  await page.goto("/entrar?depois=%2Fsobre");
  await googleAnswers(page, `${id}-2`);
  await pressGoogle(page);
  await expect(page).toHaveURL(/\/sobre$/);
  await expect(accountButton(page, new RegExp(name))).toBeVisible();
});

test("an account without a password changes its name and is deleted by typing it", async ({ page }, testInfo) => {
  await page.goto("/entrar");
  await googleAnswers(page, `${googleId(testInfo.project.name)}-1`);
  await pressGoogle(page);
  await expect(page.getByRole("heading", { level: 1, name: "Conta criada" })).toBeVisible();
  await page.getByRole("link", { name: "Agora não" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/conta");
  const nameField = page.getByLabel("Nome", { exact: true });
  await expect(nameField).toHaveValue(/^leitor_\d{6}$/);
  const name = `n_${testInfo.project.name.slice(0, 3)}_${Date.now().toString(36).slice(-6)}`;
  await nameField.fill(name);
  await page.getByRole("button", { name: "Mudar o nome" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Nome mudado." })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  const confirm = page.getByLabel(`Escreve o teu nome (${name}) para confirmar`);
  await expect(page.getByLabel("A tua palavra-passe, para confirmar")).toHaveCount(0);
  await confirm.fill("outro_nome");
  await page.getByRole("button", { name: "Apagar a conta", exact: true }).click();
  await page.getByRole("button", { name: "Apagar a conta de vez" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "O nome não é igual ao da tua conta." })).toBeVisible();
  await confirm.fill(name.toUpperCase());
  await page.getByRole("button", { name: "Apagar a conta de vez" }).click();
  await expect(page).toHaveURL(/\/\?conta=apagada$/);
});

test("coming back from Google can fail: each failure in words, with a way to try again", async ({ page }) => {
  // Without a code (cancelled at Google, or the address typed by hand).
  await page.goto("/conta/google");
  await expect(failure(page)).toHaveText("O início de sessão com Google não foi concluído.");
  await expect(page.getByRole("button", { name: "Tentar outra vez" })).toBeVisible();
  await noSeriousA11yIssues(page);

  // A Google account with no confirmed email.
  await page.goto("/entrar");
  await googleAnswers(page, `sem-email-${Date.now()}`);
  await pressGoogle(page);
  await expect(failure(page)).toHaveText("Esta conta Google não tem um email confirmado.");

  // A banned account, as at login.
  await page.goto("/entrar");
  await googleAnswers(page, `banida-${Date.now()}`);
  await pressGoogle(page);
  await expect(failure(page)).toContainText("Esta conta foi banida pela moderação.");

  // Each code works once: a reload has expired. "Tentar outra vez" starts again, back to where it was going.
  await page.goto("/entrar?depois=%2Fsobre");
  await googleAnswers(page, `g-recarregar-${Date.now()}-1`);
  await pressGoogle(page);
  await expect(page.getByRole("heading", { level: 1, name: "Conta criada" })).toBeVisible();
  await page.reload();
  await expect(failure(page)).toHaveText("O início de sessão com Google expirou. Tenta outra vez.");
  await googleAnswers(page, `g-recarregar-outra-${Date.now()}-1`);
  await waitForHydration(page);
  await page.getByRole("button", { name: "Tentar outra vez" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Conta criada" })).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/sobre$/);
});

test("Google not set up on the API: the button gives way to a note, for the rest of the visit", async ({ page }) => {
  await page.request.post(`${API}/__mock/google`, { data: { available: false } });
  try {
    await page.goto("/entrar");
    await pressGoogle(page);
    const note = page.getByRole("status").filter({ hasText: "O início de sessão com Google não está disponível." });
    await expect(note).toBeVisible();
    await expect(page.getByRole("button", { name: "Entrar com Google" })).toHaveCount(0);
    // The form still works as before.
    await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeVisible();
    await page.goto("/criar-conta");
    await expect(note).toBeVisible();
    await expect(page.getByRole("button", { name: "Entrar com Google" })).toHaveCount(0);
  } finally {
    await page.request.post(`${API}/__mock/google`, { data: { available: true } });
  }
});
