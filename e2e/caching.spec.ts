import { type APIRequestContext, expect, test, type Page } from "@playwright/test";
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

// What Cloudflare keeps (proxy.ts, lib/edgeCache.ts): Cloudflare-CDN-Cache-Control, read by Cloudflare only. The pages that
// change a few times a day are kept a day, tagged with the data they show: the backend's ping clears just those.
const DAY_LONG = "max-age=86400, stale-while-revalidate=86400, stale-if-error=604800";
for (const [url, tags] of [
  ["/parlamento", "parliament"],
  ["/governo", "government,parliament"],
  ["/presidente", "government"],
  ["/orcamento", "budget"],
  ["/contratos", "contracts,records,elections"],
  ["/contratos/20000000", "contracts,records,elections"],
  ["/historia", "government,elections,parliament"],
  ["/legislaturas", "parliament,records,government"],
  ["/percursos", "elections,government,parliament"],
  ["/deputados/1000", "parliament,government,records"],
  ["/autarcas/marta-quintela", "elections,parliament"],
  ["/sitios", "elections,parliament"],
  ["/sitios/LOCAL-010100", "elections,parliament"],
  ["/partidos", "parliament"],
  ["/eleicoes", "elections,parliament"],
] as const) {
  test(`${url} is kept by Cloudflare for a day, cleared by the ${tags} pings`, async ({ request }) => {
    const answer = await request.get(url);
    expect(answer.ok()).toBe(true);
    expect(answer.headers()["cloudflare-cdn-cache-control"]).toBe(DAY_LONG);
    expect(answer.headers()["cache-tag"]).toBe(tags);
    expect(answer.headers()["set-cookie"]).toBeUndefined();
  });
}

// The busy pages, kept briefly with no tags. They keep the Cache-Control Cloudflare kept them by before. The agenda
// groups by day and reads the time of the visit, so its stale copy lasts only 5 minutes.
for (const [url, seconds, stale] of [
  ["/", 60, 7140],
  ["/agenda", 60, 300],
  ["/iniciativas", 300, 6900],
  ["/editorial", 300, 6900],
  ["/forum", 300, 6900],
  ["/partido/be", 300, 6900],
] as const) {
  test(`${url} is kept by Cloudflare for ${seconds} s`, async ({ request }) => {
    const answer = await request.get(url);
    expect(answer.ok()).toBe(true);
    expect(answer.headers()["cloudflare-cdn-cache-control"]).toBe(
      `max-age=${seconds}, stale-while-revalidate=${stale}, stale-if-error=86400`,
    );
    expect(answer.headers()["cache-control"]).toBe(`public, s-maxage=${seconds}, stale-while-revalidate=${stale}`);
    expect(answer.headers()["cache-tag"]).toBeUndefined();
    expect(answer.headers()["set-cookie"]).toBeUndefined();
  });
}

/** Switches the mock API's outage (mocks/dev-server.ts). */
async function apiDown(request: APIRequestContext, down: boolean) {
  const answer = await request.post(`${process.env.NEXT_PUBLIC_API_URL}/__mock/outage`, { data: { down } });
  expect(answer.ok()).toBe(true);
}

// With the API down, a page Cloudflare keeps a day must not answer a calm empty page (Cloudflare would keep it): it
// answers 500, which Cloudflare never keeps, serving its last good copy instead (stale-if-error).
test.describe("with the API down", () => {
  test.afterEach(async ({ request }) => apiDown(request, false));

  test("/parlamento answers 500 once its data must be fetched again, and 200 when the API is back", async ({ request }) => {
    await apiDown(request, true);
    // As after the backend's ping: Next's own copy of the Parliament's data is dropped, so the page must ask the API.
    const ping = await request.post("/api/revalidate", {
      headers: { Authorization: "Bearer e2e-revalidate-secret" },
      data: { tags: ["parliament"] },
    });
    expect(ping.ok()).toBe(true);
    expect((await request.get("/parlamento")).status()).toBe(500);

    await apiDown(request, false);
    const back = await request.get("/parlamento");
    expect(back.status()).toBe(200);
    expect(back.headers()["cloudflare-cdn-cache-control"]).toBe(DAY_LONG);
  });
});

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
    expect(answer.headers()["cloudflare-cdn-cache-control"]).toBeUndefined();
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
