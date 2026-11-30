import { expect, test } from "@playwright/test";

/**
 * Crawler traps: a cursor link («Mais à frente», «Mais antigas») leads to a page with another one, forever, and each
 * filter starts a new chain. Crawlers are told not to follow them; the first page of each list stays crawlable, and
 * the detail pages are in the sitemap.
 */

const robotsOf = async (request: import("@playwright/test").APIRequestContext, path: string) =>
  /<meta name="robots" content="([^"]+)"/.exec(await (await request.get(path)).text())?.[1] ?? null;

test("robots.txt keeps every crawler off cursor addresses", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  // Each group repeats them: a crawler follows only the most specific group that names it.
  const groups = robots.split(/(?=User-Agent:)/).filter((group) => group.startsWith("User-Agent:"));
  expect(groups.length).toBeGreaterThan(1);
  for (const group of groups) {
    for (const path of ["/admin", "/api/", "/*?depois=", "/*&depois=", "/*?cursor=", "/*?page="]) {
      expect(group).toContain(`Disallow: ${path}\n`);
    }
  }
});

test("a page further down a list is not indexed, but its links are followed", async ({ request }) => {
  expect(await robotsOf(request, "/agenda?depois=abc")).toBe("noindex, follow");
  expect(await robotsOf(request, "/agenda?tipo=parliament&depois=abc")).toBe("noindex, follow");
  expect(await robotsOf(request, "/feedback/correcoes?depois=abc")).toBe("noindex, follow");
  // The first page stays in the index.
  expect(await robotsOf(request, "/agenda")).toBeNull();
  expect(await robotsOf(request, "/feedback/correcoes")).toBeNull();
});

test("the agenda's filters are not followed by crawlers", async ({ page }) => {
  await page.goto("/agenda");
  const types = page.getByRole("navigation", { name: "Filtrar a agenda" }).getByRole("list", { name: "Tipo" });
  const links = await types.getByRole("link").all();
  expect(links.length).toBeGreaterThan(1);
  for (const link of links) await expect(link).toHaveAttribute("rel", "nofollow");
});

test("the corrections' «Mais antigas» is not followed by crawlers", async ({ page }) => {
  await page.goto("/feedback/correcoes");
  const more = page.getByRole("link", { name: /Mais antigas/ });
  await expect(more).toHaveAttribute("href", /\?depois=/);
  await expect(more).toHaveAttribute("rel", "nofollow");
});
