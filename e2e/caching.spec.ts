import { expect, test, type Page } from "@playwright/test";
import { waitForHydration } from "./helpers";

/**
 * The pages a list page fetches in advance (Next's prefetch of each link in view), by path. One visit to a long list
 * must not fetch dozens of pages: bots crawl these lists all day.
 */
async function prefetchedPaths(page: Page, url: string): Promise<string[]> {
  const prefetched: string[] = [];
  page.on("request", (request) => {
    const headers = request.headers();
    if (headers["next-router-prefetch"] || headers["next-router-segment-prefetch"]) prefetched.push(new URL(request.url()).pathname);
  });
  await page.goto(url);
  await waitForHydration(page);
  await page.mouse.wheel(0, 4000);
  // Next prefetches links in view once the browser is idle.
  await page.waitForTimeout(1500);
  return prefetched;
}

for (const [url, item] of [
  ["/", /^\/article\//],
  ["/sitios", /^\/sitios\/./],
  ["/iniciativas", /^\/iniciativas\/\d/],
  ["/partidos", /^\/partido\//],
  ["/eleicoes", /^\/eleicoes\/./],
  ["/editorial", /^\/editorial\/./],
] as const) {
  test(`${url} does not fetch the pages it lists in advance`, async ({ page }) => {
    const paths = await prefetchedPaths(page, url);
    expect(paths.filter((path) => item.test(path))).toEqual([]);
  });
}

// Social previews are drawn from data that rarely changes: Cloudflare may keep them for a day.
for (const url of ["/opengraph-image", "/deputados/1000/opengraph-image", "/iniciativas/5000/opengraph-image"]) {
  test(`${url} can be kept by a shared cache`, async ({ request }) => {
    const answer = await request.get(url);
    expect(answer.ok()).toBe(true);
    expect(answer.headers()["cache-control"]).toMatch(/^public, .*s-maxage=86400/);
  });
}

// Pages that are the same for every reader: Cloudflare may keep them (the reader's own bits load in the browser).
for (const [url, seconds] of [
  ["/iniciativas/5000", 300],
  ["/deputados/1000", 3600],
  ["/autarcas/marta-quintela", 3600],
  ["/sitios/LOCAL-010100", 3600],
  ["/editorial/a-maioria-que-nao-existe", 300],
  // The front page and the lists: the busiest pages, kept briefly.
  ["/", 60],
  ["/iniciativas", 300],
  ["/partidos", 300],
  ["/eleicoes", 300],
  ["/sitios", 300],
  ["/editorial", 300],
] as const) {
  test(`${url} can be kept by a shared cache for ${seconds} s`, async ({ request }) => {
    const answer = await request.get(url);
    expect(answer.ok()).toBe(true);
    // Next's expireTime (next.config.ts) is 7200: what's left after the page's own time can be served stale while it refreshes.
    expect(answer.headers()["cache-control"]).toBe(`s-maxage=${seconds}, stale-while-revalidate=${7200 - seconds}`);
    // The same for everyone: nothing about the reader rides on it.
    expect(answer.headers()["set-cookie"]).toBeUndefined();
  });
}

// Contracts never change once published, and scrapers crawl hundreds of thousands of them: a day. Longer than
// expireTime, so Next adds no stale-while-revalidate (kept at 7200 for the other pages).
test("a contract's page can be kept by a shared cache for a day", async ({ request }) => {
  const answer = await request.get("/contratos/20000000");
  expect(answer.ok()).toBe(true);
  expect(answer.headers()["cache-control"]).toBe("s-maxage=86400");
  expect(answer.headers()["set-cookie"]).toBeUndefined();
});

// A filter, a search or another page of a list is drawn per visit (each address its own): only the plain address is kept.
for (const url of [
  "/?partido=ps",
  "/?q=orcamento",
  "/iniciativas?fase=debate",
  "/editorial?tipo=opinion",
  "/editorial?pagina=2",
  "/sitios?mapa=distritos",
]) {
  test(`${url} is drawn per visit`, async ({ request }) => {
    const answer = await request.get(url);
    expect(answer.ok()).toBe(true);
    expect(answer.headers()["cache-control"]).toMatch(/no-store/);
  });
}

// A reader's saved feed or layout (cookies) is drawn for them, never from the shared copy.
for (const cookie of ["feed-view=lista", "feed=partido%3Dps"]) {
  test(`the front page with the ${cookie.split("=")[0]} cookie is drawn per visit`, async ({ request }) => {
    const answer = await request.get("/", { headers: { cookie } });
    expect(answer.ok()).toBe(true);
    expect(answer.headers()["cache-control"]).toMatch(/no-store/);
  });
}

test("the per-visit copies have no address of their own", async ({ request }) => {
  for (const url of ["/_dinamico", "/_dinamico/iniciativas", "/_dinamico/iniciativas?fase=debate"]) {
    expect((await request.get(url)).status()).toBe(404);
  }
});

// The editorial post's comments load in the browser (the page is kept by a shared cache): the lists' "N comentários"
// links still land on them.
test("a link to a post's comments lands on them once they load", async ({ page }) => {
  await page.goto("/editorial/o-que-muda-no-orcamento#comentarios");
  const section = page.getByRole("region", { name: /Comentários/ });
  await expect(section.getByText("Bem explicado, obrigado.")).toBeVisible();
  await expect(section.getByRole("heading", { name: /Comentários/ })).toBeInViewport();
});
