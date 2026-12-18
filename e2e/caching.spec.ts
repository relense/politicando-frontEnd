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
  // Lists with no filters: the busiest pages, kept briefly.
  ["/partidos", 300],
  ["/eleicoes", 300],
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

// The front page and the lists with filters, at their plain address (proxy.ts): drawn per visit, but the same for
// everyone, so Cloudflare may keep them briefly, with the same time to serve stale as the others. The agenda groups by
// day and reads the time of the visit, so its stale copy lasts only 5 minutes.
for (const [url, seconds, stale] of [
  ["/", 60, 7140],
  ["/agenda", 60, 300],
  ["/iniciativas", 300, 6900],
  ["/editorial", 300, 6900],
  ["/sitios", 300, 6900],
  // Lists that change a few times a day at most (the backend's jobs): an hour. The Government and the history read the
  // day of the visit, so their stale copy lasts only 5 minutes, like the agenda's.
  ["/parlamento", 3600, 3600],
  ["/orcamento", 3600, 3600],
  ["/contratos", 3600, 3600],
  ["/governo", 3600, 300],
  ["/historia", 3600, 300],
  // Few posts yet; kept briefly so new threads still show soon.
  ["/forum", 300, 6900],
] as const) {
  test(`${url} can be kept by a shared cache for ${seconds} s`, async ({ request }) => {
    const answer = await request.get(url);
    expect(answer.ok()).toBe(true);
    expect(answer.headers()["cache-control"]).toBe(`public, s-maxage=${seconds}, stale-while-revalidate=${stale}`);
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
  "/agenda?tipo=parliament",
  "/agenda?depois=abc",
  "/iniciativas?fase=debate",
  "/editorial?tipo=opinion",
  "/editorial?pagina=2",
  "/sitios?mapa=distritos",
  "/parlamento?partido=PS",
  "/contratos?local=LOCAL-010100",
  "/governo?membro=1",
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
