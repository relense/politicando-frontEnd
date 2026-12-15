import { expect, test } from "@playwright/test";
import { noSeriousA11yIssues } from "./helpers";

test("president page: profile, the laws in this term, the explainer and former Presidents", async ({ page }) => {
  await page.goto("/presidente");
  await expect(page.getByRole("heading", { level: 1, name: "O Presidente da República" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Teresa Albuquerque" })).toBeVisible();
  await expect(page).toHaveTitle(/Teresa Albuquerque, Presidente da República/);
  await expect(page.getByText("promulgadas", { exact: true })).toBeVisible();
  // Each veto counts (a law vetoed twice is 2): vetoes, not laws.
  await expect(page.getByText("vetos", { exact: true })).toBeVisible();
  // Decisions, not decrees: a law vetoed and then promulgated is two.
  await expect(page.getByText(/^45 decisões sobre decretos da Assembleia da República, e \d+ à espera\.$/)).toBeVisible();
  await expect(page.getByText(/71 promulgadas e 5 vetos, 2 deles por inconstitucionalidade\./)).toBeVisible();
  await expect(page.getByRole("heading", { name: /Na secretária do Presidente/ })).toBeVisible();
  const desk = page.getByRole("region", { name: /Na secretária do Presidente/ });
  await expect(desk.getByText(/dia \d+ de 20|À espera de decisão/).first()).toBeVisible();
  // The three choices are what the President may do, not what was done: labelled so.
  const choices = desk.getByRole("list", { name: "Possíveis decisões" }).first();
  await expect(choices.getByRole("listitem")).toHaveCount(3);
  await expect(desk.getByText("Possíveis decisões:").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "O que faz o Presidente da República" })).toBeVisible();
  // As on the Government page, the post is explained first: before the person and the laws.
  const order = await page.locator("main h2").allTextContents();
  expect(order.indexOf("O que faz o Presidente da República")).toBeLessThan(order.indexOf("Teresa Albuquerque"));
  expect(order.indexOf("Teresa Albuquerque")).toBeLessThan(order.indexOf("As leis do Parlamento neste mandato"));
  await expect(page.getByText("Jorge Vilalobos")).toBeVisible();

  const ld = await page.locator('main script[type="application/ld+json"]').textContent();
  expect(JSON.parse(ld!)).toMatchObject({ "@type": "Person", name: "Teresa Albuquerque" });

  await page.getByText("Ler a biografia completa").click();
  await expect(page.getByText(/Foi eleita Presidente da República/)).toBeVisible();

  const vetoes = page.getByRole("region", { name: "Vetos" });
  // A law vetoed and then promulgated says what happened in between; its page explains more.
  const overcome = vetoes.getByRole("article").filter({ hasText: "Vetada e depois promulgada" }).first();
  await expect(overcome).toContainText(/Vetada.* a \d\d-\d\d-\d{4}\. O Parlamento voltou a aprová-la/);
  await overcome.getByRole("heading").getByRole("link").click();
  await expect(page.getByText("O que aconteceu:")).toBeVisible();
  await expect(page.getByText(/Depois de um veto, a lei volta ao Parlamento/)).toBeVisible();
  // In the order it happened: the veto, Parliament's vote again, then the promulgation.
  const timeline = page.getByRole("region", { name: "No Presidente da República" }).getByRole("listitem");
  const steps = await timeline.allTextContents();
  const at = (pattern: RegExp) => steps.findIndex((step) => pattern.test(step));
  expect(at(/^Vetada/)).toBeLessThan(at(/^O Parlamento voltou a votá-la/));
  expect(at(/^O Parlamento voltou a votá-la/)).toBeLessThan(at(/^Promulgada/));
  // The vote after the veto says, in plain words, what it was; the list says its order.
  await expect(page.getByText("Da votação mais recente para a mais antiga.")).toBeVisible();
  await expect(page.getByText(/O que foi esta votação: Depois do veto, o Parlamento mudou a lei/)).toBeVisible();
  // «O que faz o Presidente com as leis» lands on the card about promulgating and vetoing.
  await page.getByRole("link", { name: "O que faz o Presidente com as leis" }).click();
  await expect(page).toHaveURL(/\/presidente#promulga-ou-veta$/);
  await expect(page.locator("#promulga-ou-veta")).toBeInViewport();
  await noSeriousA11yIssues(page);
  await page.goto("/presidente");
  await vetoes.getByRole("link", { name: "Ver todos os vetos" }).click();
  await expect(page).toHaveURL(/\/iniciativas\?fase=vetoed$/);
  await expect(page.locator("a:visible", { hasText: /^Vetada/ }).first()).toHaveAttribute("aria-current", "page");
});

test("initiatives: plain titles, topic and status filters, more on demand, and the detail page", async ({ page }) => {
  await page.goto("/iniciativas");
  await expect(page.getByRole("heading", { level: 1, name: "O que está a mudar nas leis" })).toBeVisible();
  const list = page.getByRole("list", { name: "Iniciativas" });
  await expect(list.getByRole("article")).toHaveCount(20);
  await expect(list.getByText("não muda nenhuma lei").first()).toBeVisible();
  await page.getByRole("button", { name: "Carregar mais 20" }).click();
  await expect(list.getByRole("article")).toHaveCount(40);

  await page
    .getByRole("navigation", { name: "Temas" })
    .getByRole("link", { name: /^Saúde/ })
    .click();
  await expect(page).toHaveURL(/tema=saude/);
  await expect(list.getByRole("article").first()).toBeVisible();
  for (const article of await list.getByRole("article").all())
    await expect(article.getByRole("link", { name: "Saúde", exact: true })).toBeVisible();

  // The phases: pills above the list on phones, "o caminho de uma lei" beside it on larger screens.
  await page.locator('a:visible[href$="fase=published"]').first().click();
  await expect(page).toHaveURL(/tema=saude&fase=published/);
  await expect(page.getByRole("link", { name: /Tema: Saúde/ })).toBeVisible();
  // The phase says what it means, and the path keeps each phase's number.
  await expect(page.getByText(/^Lei: Publicada em Diário da República/)).toBeVisible();
  // Old addresses still land on the same phase.
  await page.goto("/iniciativas?presidente=vetoed");
  await expect(page.locator("a:visible", { hasText: /^Vetada/ }).first()).toHaveAttribute("aria-current", "page");
  await page.goto("/iniciativas?tema=saude");

  // What it is and its number link to its page on parlamento.pt.
  await expect(
    list
      .getByRole("article")
      .first()
      .getByRole("link", { name: /n\.º \d+ \(no site do Parlamento/ }),
  ).toHaveAttribute("href", /^https:\/\/www\.parlamento\.pt\/ActividadeParlamentar\/Paginas\/DetalheIniciativa\.aspx\?BID=\d+$/);
  await list.getByRole("heading").first().getByRole("link").click();
  await expect(page).toHaveURL(/\/iniciativas\/\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Título oficial:")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Como votaram os partidos" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Ler o texto oficial/ })).toHaveAttribute("href", /^https:/);
  await expect(page.getByRole("link", { name: /n\.º \d+ \(no site do Parlamento/ })).toHaveAttribute("href", /parlamento\.pt\/.*BID=\d+$/);
  await expect(page.getByRole("link", { name: /Ver no site do Parlamento/ })).toHaveAttribute(
    "href",
    /^https:\/\/www\.parlamento\.pt\/ActividadeParlamentar\/Paginas\/DetalheIniciativa\.aspx\?BID=\d+$/,
  );
  await expect(page.getByRole("link", { name: "Discutir no fórum" })).toHaveAttribute("href", /\/forum\/geral\?iniciativa=\d+#nova/);
});

test("an initiative says what it proposes, written by AI from its official text; without a summary, nothing shows", async ({ page }) => {
  await page.goto("/iniciativas/5000");
  const section = page.getByRole("region", { name: "O que propõe" });
  await expect(section).toContainText("Texto de exemplo: diz em poucas frases o que a iniciativa muda e para quem.");
  await expect(section).toContainText("Resumo escrito por IA a partir do texto oficial");
  await expect(section.getByRole("link", { name: /texto oficial/ })).toHaveAttribute("href", /^https:\/\/app\.parlamento\.pt\//);
  await expect(section.getByRole("link", { name: "Como usamos IA" })).toHaveAttribute("href", "/sobre#inteligencia-artificial");
  await noSeriousA11yIssues(page);

  // The mock's fourth initiative has no summary yet.
  await page.goto("/iniciativas/4997");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "O que propõe" })).toHaveCount(0);
});

test("initiatives: search the titles and change the order, keeping the topic", async ({ page }) => {
  await page.goto("/iniciativas?tema=saude");
  const list = page.getByRole("list", { name: "Iniciativas" });
  const firstLink = list.getByRole("heading").first().getByRole("link");
  const first = await firstLink.textContent();
  const newest = await firstLink.getAttribute("href");
  await page.getByRole("link", { name: "Mais antigas" }).click();
  await expect(page).toHaveURL(/tema=saude&ordem=antigas/);
  await expect(page.getByText("mais antigas primeiro")).toBeVisible();
  await expect(list.getByRole("heading").first().getByRole("link")).not.toHaveAttribute("href", newest!);

  const words = (first ?? "").split(/\s+/).find((word) => /^\p{L}{7,}$/u.test(word))!;
  await page.getByRole("searchbox", { name: "Filtrar iniciativas" }).fill(words);
  await page.getByRole("button", { name: "Procurar" }).click();
  await expect(page).toHaveURL(new RegExp(`tema=saude&ordem=antigas&q=`));
  await expect(page.getByRole("link", { name: new RegExp(`Pesquisa: «${words}»`) })).toBeVisible();
  for (const heading of await list.getByRole("heading").all()) await expect(heading).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("initiative detail: unknown id is a 404, and list cards link to the detail page", async ({ page }) => {
  const missing = await page.goto("/iniciativas/123");
  expect(missing?.status()).toBe(404);

  await page.goto("/iniciativas/5000");
  await expect(page.getByRole("heading", { name: "No Presidente da República" })).toBeVisible();

  await page.goto("/iniciativas");
  await page.getByRole("list", { name: "Iniciativas" }).getByRole("listitem").first().getByRole("heading").getByRole("link").click();
  await expect(page).toHaveURL(/\/iniciativas\/\d+$/);
});

test("initiatives show the news about them: a line on the card, the open vote, and a column on the page, newest first, vote or not", async ({
  page,
}) => {
  await page.goto("/iniciativas");
  await expect(page.getByRole("link", { name: /^\d+ com previsão aberta/ })).toHaveAttribute("href", "/previsoes");
  // 5000: an open vote and its latest headlines in the list.
  const withPoll = page.getByRole("article").filter({ has: page.locator('a[href="/iniciativas/5000"]') });
  await expect(withPoll).toContainText("Previsão aberta");
  await expect(withPoll).toContainText(/Passa ou chumba\? Vai a votos/);
  await expect(withPoll.getByRole("link", { name: /^Prever/ })).toHaveAttribute("href", "/iniciativas/5000#previsao-iniciativa");
  await expect(withPoll).toContainText("3 notícias");
  await withPoll.getByRole("button", { name: /^Abrir/ }).click();
  await expect(withPoll.getByRole("list", { name: "Últimas notícias" }).getByRole("listitem")).toHaveCount(3);
  await expect(withPoll.getByRole("link", { name: "Ver as 3 notícias na página da iniciativa →" })).toHaveAttribute(
    "href",
    "/iniciativas/5000#noticias",
  );
  await noSeriousA11yIssues(page);
  // 4995: no headlines in the list; they load when opened.
  const lazy = page.getByRole("article").filter({ has: page.locator('a[href="/iniciativas/4995"]') });
  await lazy.getByRole("button", { name: /^Abrir/ }).click();
  await expect(lazy.getByRole("list", { name: "Últimas notícias" }).getByRole("listitem")).toHaveCount(3);
  // 4990 has news and no Passa ou chumba.
  await page.goto("/iniciativas/4990");
  const news = page.getByRole("region", { name: /Notícias sobre esta proposta/ });
  await expect(news.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("region", { name: "Passa ou chumba?" })).toHaveCount(0);
  const dates = await news.locator("time").evaluateAll((items) => items.map((item) => item.getAttribute("datetime") ?? ""));
  expect(dates).toEqual([...dates].sort().reverse());
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const path of ["/presidente", "/iniciativas", "/iniciativas?tema=saude", "/iniciativas/5000"]) {
    test(`no accessibility violations: ${path} (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      await noSeriousA11yIssues(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    });
  }
}

test("initiatives: filter by the party that proposed them", async ({ page, isMobile }) => {
  await page.goto("/iniciativas");
  const nav = page.getByRole("navigation", { name: isMobile ? "Partido que propôs" : "Quem propôs" });
  await nav.getByRole("link", { name: /^PS\b/ }).click();
  await expect(page).toHaveURL(/partido=ps/);
  await expect(page.getByRole("heading", { level: 2, name: "Partido Socialista" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Partido: PS/ })).toBeVisible();
  await expect(page).toHaveTitle(/Iniciativas do Partido Socialista/);
  // The filter stays when searching or changing the order, and goes with its chip.
  await page.getByRole("link", { name: "Mais antigas" }).click();
  await expect(page).toHaveURL(/partido=ps&ordem=antigas/);
  await page.getByRole("link", { name: /Partido: PS/ }).click();
  await expect(page).not.toHaveURL(/partido=/);
});

test("words of politics explain themselves: rest the pointer on one, or tap it on a phone", async ({ page, isMobile }) => {
  await page.goto("/presidente");
  const vetoes = page.getByRole("button", { name: "vetos", exact: true });
  if (isMobile) await vetoes.tap();
  else await vetoes.hover();
  await expect(page.getByRole("tooltip")).toContainText("recusou assinar a lei");
  await expect(vetoes).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  // The one at the right edge stays on the screen.
  const waiting = page.getByRole("button", { name: "à espera", exact: true });
  await waiting.click();
  const box = (await page.getByRole("tooltip").boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await noSeriousA11yIssues(page);
});

test("initiative cards say how the parties voted the last time: the result, then who voted for, against and abstained", async ({
  page,
}) => {
  await page.goto("/iniciativas");
  const votes = page.getByRole("group", { name: "Como votaram os partidos" });
  await expect(votes.first()).toBeVisible();
  const split = votes.filter({ hasNotText: "por unanimidade" }).first();
  await split.scrollIntoViewIfNeeded();
  await expect(split).toContainText("A favor");
  await expect(split).toContainText(/Aprovado|Rejeitado/);
  await expect(split).toContainText("Contra");
  await expect(split.getByText(/^PS$/).or(split.getByText(/^PSD$/)).first()).toBeVisible();
  await expect(votes.filter({ hasText: "por unanimidade" }).first()).not.toContainText("A favor");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await noSeriousA11yIssues(page);
});
