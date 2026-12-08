import { expect, test } from "@playwright/test";
import { FEATURES } from "../lib/features";
import { gotoReady, noSeriousA11yIssues } from "./helpers";

// The front page may be a cached copy: once loaded, it asks for the stories' numbers now and shows them in place.
test("story cards show the live Importa and comment numbers, asked for once", async ({ page }) => {
  test.skip(!FEATURES.stories, "stories are off in this build");
  let requests = 0;
  await page.route("**/stories/counts?*", async (route) => {
    requests += 1;
    const ids = new URL(route.request().url()).searchParams.get("ids")!.split(",").map(Number);
    await route.fulfill({
      json: { items: ids.map((id) => ({ id, storyId: id, importa: id === 100 ? 4242 : 1, importance: 1, comments: id === 100 ? 77 : 0 })) },
    });
  });
  await gotoReady(page, "/");
  const card = page.locator("main article").filter({ hasText: "Notícia de teste número 100:" }).first();
  await expect(card.getByRole("button", { name: /leitores dizem que/ })).toContainText(/4\s?242/);
  await expect(card.getByRole("link", { name: /77 comentários/ })).toBeVisible();
  expect(requests).toBe(1);
  await noSeriousA11yIssues(page);
});
