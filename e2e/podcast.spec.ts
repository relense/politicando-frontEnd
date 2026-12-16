import { expect, test, type Page } from "@playwright/test";
import { nextEpisodeDay } from "../lib/podcast";
import { noSeriousA11yIssues } from "./helpers";

const FIRST = "/podcast/2026-12-14-o-orcamento-na-reta-final";

/** Five minutes of silence as a WAV, so the player plays for real without reaching the CDN. */
function silence(seconds = 300): Buffer {
  const rate = 8000;
  const data = Buffer.alloc(rate * seconds, 128);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** The CDN is never contacted: covers are blank and every mp3 is the silence above. */
async function stubCdn(page: Page) {
  const audio = silence();
  // Like the CDN, it answers byte ranges, so the player can skip ahead.
  await page.route(/cdn\.politicando\.pt\//, (route) => {
    if (!route.request().url().endsWith(".mp3")) return route.fulfill({ status: 404, body: "" });
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers()["range"] ?? "");
    if (!range) return route.fulfill({ status: 200, contentType: "audio/wav", headers: { "accept-ranges": "bytes" }, body: audio });
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), audio.length - 1) : audio.length - 1;
    return route.fulfill({
      status: 206,
      contentType: "audio/wav",
      headers: { "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${audio.length}` },
      body: audio.subarray(start, end + 1),
    });
  });
}

test("/podcast leads to every episode, on the blog's Podcasts filter", async ({ page }) => {
  await page.goto("/podcast");
  await expect(page).toHaveURL(/\/editorial\?tipo=podcast$/);
  await expect(page.getByRole("region", { name: /^Todos os episódios/ })).toBeVisible();
});

test("an episode's page: how it was made, where to listen, the show notes, the script, more to read and the episodes beside it", async ({
  page,
}) => {
  await stubCdn(page);
  await page.goto(FIRST);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("O Orçamento na reta final, explicado");
  await expect(page.getByText("Podcast · Episódio 25")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Caminho" })).toContainText("Blog / Podcast / Episódio 25");
  await expect(page.getByText(/Guião gerado por IA, voz sintética, não revisto por uma pessoa\./)).toBeVisible();
  await expect(page.getByText("Segunda, 14 de dezembro de 2026 · 6 min")).toBeVisible();
  await expect(page.getByRole("list", { name: "Partidos mencionados" }).getByRole("link")).toHaveCount(2);
  await expect(page.getByRole("list", { name: "Partidos mencionados" })).toContainText("Partido Socialista");
  await expect(page.getByRole("list", { name: "Temas" })).toContainText("Orçamento");

  // Spotify and RSS only, for now; the link to this episode can be copied.
  const apps = page.getByRole("region", { name: "Ouvir na tua app" });
  await expect(apps.getByRole("link")).toHaveCount(2);
  await expect(apps.getByRole("link", { name: /^Spotify/ })).toHaveAttribute(
    "href",
    "https://open.spotify.com/show/6qMcWa60jvf3CqsSZtzPtT",
  );
  await expect(apps.getByRole("link", { name: /^RSS/ })).toHaveAttribute("href", "https://api.politicando.pt/podcast.xml");
  await expect(apps.getByRole("button", { name: "Copiar link do episódio" })).toBeVisible();

  // The show notes: links open in a new tab; a script and a script link never get through.
  const notes = page.getByRole("region", { name: "Sobre este episódio" });
  const source = notes.getByRole("link", { name: /Assembleia da República/ });
  await expect(source).toHaveAttribute("href", "https://www.parlamento.pt/");
  await expect(source).toHaveAttribute("target", "_blank");
  await expect(source).toHaveAttribute("rel", /noopener/);
  await expect(notes.getByRole("link", { name: /ligação estranha/ })).toHaveCount(0);
  await expect(notes).not.toContainText("alert(1)");
  expect(await page.locator("main script:not([type='application/ld+json'])").count()).toBe(0);

  // The script opens in place; more to read sits beside it.
  await page.getByText("Ler o guião do episódio").click();
  await expect(page.getByText("Bom dia. Este é o resumo de ontem na política.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Ler mais" }).getByRole("link")).toHaveAttribute(
    "href",
    "/editorial/o-que-muda-no-orcamento",
  );

  // «Seguir na tua app» opens the show's apps in a small modal; Esc closes it.
  await page.getByRole("button", { name: "Seguir na tua app" }).click();
  const follow = page.getByRole("dialog", { name: "Seguir o podcast" });
  await expect(follow.getByRole("link", { name: /^Spotify/ })).toHaveAttribute(
    "href",
    "https://open.spotify.com/show/6qMcWa60jvf3CqsSZtzPtT",
  );
  await expect(follow.getByRole("link", { name: /^RSS/ })).toBeVisible();
  await noSeriousA11yIssues(page);
  await page.keyboard.press("Escape");
  await expect(follow).toBeHidden();

  // For search engines and link previews.
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://politicando.pt" + FIRST);
  await expect(page.locator('meta[property="og:audio"]')).toHaveAttribute(
    "content",
    "https://cdn.politicando.pt/podcast/episodes/0000-25.mp3",
  );
  const data = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(data.some((text) => text.includes('"@type":"PodcastEpisode"'))).toBe(true);
  await noSeriousA11yIssues(page);

  // The newest: no newer one yet, so the next is the coming weekday morning, while that's still ahead. The mock's
  // dates are fixed, so whether it shows depends on today (the rule itself: tests/podcastHelpers.test.ts).
  const around = page.getByRole("navigation", { name: "Outros episódios" });
  const upcoming = nextEpisodeDay("2026-12-14T07:00:00.000Z", new Date());
  if (upcoming) await expect(around).toContainText(`${upcoming.label}Ainda não saiu`);
  else await expect(around.getByText("Ainda não saiu")).toHaveCount(0);
  await around.getByRole("link", { name: /Episódio anterior · 11 dez\./ }).click();
  await expect(page).toHaveURL(/\/podcast\/2026-12-11-a-semana-no-parlamento-comeca-com-a-saude$/);
  await expect(page.getByRole("navigation", { name: "Outros episódios" }).getByRole("link", { name: /Próximo episódio/ })).toHaveAttribute(
    "href",
    FIRST,
  );
  // No chapters, script or related post on this one: those sections aren't there.
  await expect(page.getByRole("region", { name: "Neste episódio" })).toHaveCount(0);
  await expect(page.getByText("Ler o guião do episódio")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Ler mais" })).toHaveCount(0);
});

test("the player: plays our own audio, skips, follows the chapters, and remembers where the reader stopped", async ({ page }) => {
  await stubCdn(page);
  await page.goto(FIRST);
  const play = page.getByRole("button", { name: "Ouvir: O Orçamento na reta final, explicado" });
  await play.click();
  await expect(page.getByRole("button", { name: "Pausa: O Orçamento na reta final, explicado" })).toBeVisible();

  // A chapter plays from its start, and is marked as playing.
  const chapters = page.getByRole("region", { name: "Neste episódio" });
  await chapters.getByRole("button", { name: /Reações à reforma da Educação/ }).click();
  await expect(chapters.getByRole("button", { name: /Reações à reforma da Educação/ })).toHaveAttribute("aria-current", "true");
  await expect(page.getByText("A ouvir: Reações à reforma da Educação")).toBeVisible();
  await page.getByRole("button", { name: "Avançar 15 segundos" }).click();
  await expect(page.getByRole("slider", { name: "Posição no episódio" })).toHaveAttribute("aria-valuetext", /^1:2\d de 5:00/);

  await page.getByRole("button", { name: "Velocidade: 1×. Mudar" }).click();
  await expect(page.getByRole("button", { name: /^Velocidade: 1.25×/ })).toBeVisible();
  await page.getByRole("button", { name: "Pausa: O Orçamento na reta final, explicado" }).click();
  await expect(page.getByRole("button", { name: "Ouvir: O Orçamento na reta final, explicado" })).toBeVisible();

  // Kept in this browser: the list says how much is left.
  await page.goto("/editorial?tipo=podcast");
  const list = page.getByRole("region", { name: /^Todos os episódios/ });
  await expect(list.getByRole("article")).toContainText("Faltam 4 min");
  // Back on the page, it starts where it stopped.
  await page.goto(FIRST);
  await expect(page.getByRole("slider", { name: "Posição no episódio" })).toHaveAttribute("aria-valuetext", /^1:2\d de/);
});

test("a row's ▶ plays the episode in the list; its yellow bar shows from the first second, drags, and tells the time under the pointer", async ({
  page,
}) => {
  await stubCdn(page);
  await page.goto("/editorial?tipo=podcast");
  const list = page.getByRole("region", { name: /^Todos os episódios/ });
  const row = list
    .locator("li")
    .filter({ has: page.getByRole("heading", { name: "A semana no Parlamento começa com a saúde" }) })
    .first();
  await expect(row).not.toContainText("Faltam");
  await row.getByRole("button", { name: "Ouvir: A semana no Parlamento começa com a saúde" }).click();
  await expect(row.getByRole("button", { name: "Pausa: A semana no Parlamento começa com a saúde" })).toBeVisible();
  await expect(row).toContainText(/Faltam [56] min/);
  const bar = row.getByRole("slider", { name: "Posição em: A semana no Parlamento começa com a saúde" });
  await expect(bar).toBeVisible();
  // Paused, the bar can be dragged to another place, and the hover shows the time under the pointer.
  await row.getByRole("button", { name: "Pausa: A semana no Parlamento começa com a saúde" }).click();
  const box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(row.getByText(/^[23]:\d\d$/)).toBeVisible();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(bar).toHaveAttribute("aria-valuetext", /^[45]:\d\d de \d:\d\d$/);
  await expect(row).toContainText(/Faltam 1 min|Faltam 2 min/);
  await expect(row.getByRole("button", { name: "Ouvir: A semana no Parlamento começa com a saúde" })).toBeVisible();
  // ▶ is small and in the cover's corner, not over half of it.
  const cover = await row.locator("span.relative.self-start").first().boundingBox();
  const pause = await row.getByRole("button", { name: "Ouvir: A semana no Parlamento começa com a saúde" }).boundingBox();
  expect(pause!.width).toBeLessThan(cover!.width / 2.5);
});

test("an episode that doesn't exist is the normal not-found page", async ({ page }) => {
  const response = await page.goto("/podcast/2020-01-01-nao-existe");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Página não encontrada" })).toBeVisible();
});

test("the podcast box on the home page plays our newest episode right there; the apps are there for those who prefer them", async ({
  page,
  isMobile,
}) => {
  await stubCdn(page);
  const spotify: string[] = [];
  page.on("request", (request) => {
    if (/spotify\.com/.test(request.url())) spotify.push(request.url());
  });
  await page.goto("/");
  const box = page.getByRole("region", { name: /^O dia de ontem na política/ }).filter({ visible: true });
  if (isMobile) await box.scrollIntoViewIfNeeded();
  await expect(box.getByRole("link", { name: /^O dia de ontem na política/ })).toHaveAttribute("href", "/editorial?tipo=podcast");
  await expect(box.getByRole("link", { name: "O Orçamento na reta final, explicado" })).toHaveAttribute("href", FIRST);
  await expect(box.getByRole("list", { name: /^Ouvir em/ }).getByRole("link")).toHaveCount(2);
  // ▶ is above the box's link: it plays our mp3 here, with the chapters on the bar; nothing from Spotify.
  // Before playing: just the episode and a big ▶, with its date and length; no bar or controls yet.
  await expect(box.getByRole("slider", { name: "Posição no episódio" })).toHaveCount(0);
  await expect(box.getByText(/· \d+:\d\d$/)).toBeVisible();
  await box.getByRole("button", { name: "Ouvir: O Orçamento na reta final, explicado" }).click();
  await expect(page).toHaveURL(/\/$/);
  // Playing, the card opens into a player: the bar in chapters, the time gone and left, speed, ±15 s and the episode's page.
  await expect(box.getByRole("button", { name: "Pausa: O Orçamento na reta final, explicado" })).toBeVisible();
  await expect(box.getByRole("slider", { name: "Posição no episódio" })).toBeVisible();
  await expect(box.getByText("A ouvir: Abertura e o dia no Parlamento")).toBeVisible();
  await expect(box.getByText(/^−\d+:\d\d$/)).toBeVisible();
  await expect(box.getByRole("button", { name: "Avançar 15 segundos" })).toBeVisible();
  await expect(box.getByRole("button", { name: /^Velocidade: 1×/ })).toBeVisible();
  await expect(box.getByRole("link", { name: "Abrir a página do episódio" })).toHaveAttribute("href", FIRST);
  await expect(box.locator("iframe")).toHaveCount(0);
  await box.getByRole("button", { name: "Pausa: O Orçamento na reta final, explicado" }).click();
  await noSeriousA11yIssues(page);
  expect(spotify).toEqual([]);
});

test("«Copiar link» copies the episode's address and says so in its own place, even on a narrow phone", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "clipboard permissions");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 320, height: 800 });
  await stubCdn(page);
  await page.goto(FIRST);
  const apps = page.getByRole("region", { name: "Ouvir na tua app" });
  // Its name changes with its text, so it's found by either.
  const button = apps.getByRole("button", { name: /^(Copiar link do episódio|Ligação copiada)$/ });
  await expect(button).toHaveAccessibleName("Copiar link do episódio");
  await button.click();
  await expect(button).toHaveText("Ligação copiada");
  await expect(apps.getByRole("status")).toHaveText("Ligação copiada");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(FIRST, page.url()).href);
  const heading = await apps.getByRole("heading", { name: "Ouvir na tua app" }).boundingBox();
  const done = await button.boundingBox();
  expect(done!.x).toBeGreaterThanOrEqual(heading!.x + heading!.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const path of [FIRST, "/editorial?tipo=podcast", "/editorial", "/"]) {
    test(`no accessibility violations, no sideways scroll: ${path} (${colorScheme})`, async ({ page }) => {
      await stubCdn(page);
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      await noSeriousA11yIssues(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    });
  }
}
