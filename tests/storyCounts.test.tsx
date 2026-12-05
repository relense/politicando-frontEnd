import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import type { ReactNode } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyImportaAnswer, ImportaButton } from "@/components/ImportaButton";
import { StoryCommentCount } from "@/components/StoryCommentCount";
import { getStoryCounts } from "@/lib/api/stories";
import { forgetStoryCounts } from "@/lib/storyCounts";
import { API, handlers } from "@/mocks/handlers";

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  server.resetHandlers();
  forgetStoryCounts();
});
afterAll(() => server.close());

const wrap = (node: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);

describe("GET /stories/counts (docs/stories-api.md, «Live counts on cached pages»)", () => {
  it("answers by the id asked for, also for a story joined into another", async () => {
    server.use(
      http.get(`${API}/stories/counts`, () =>
        HttpResponse.json({
          items: [
            { id: 2619, storyId: 2619, importa: 2, importance: 1, comments: 3 },
            { id: 2588, storyId: 2601, importa: 5, importance: 0.8, comments: 0 },
          ],
        }),
      ),
    );
    const counts = await getStoryCounts([2619, 2588, 9999]);
    expect(counts.get(2588)).toEqual({ importa: 5, importance: 0.8, comments: 0 });
    expect(counts.get(2619)).toEqual({ importa: 2, importance: 1, comments: 3 });
    // Left out by the API (gone or hidden): no answer, the page's numbers stay.
    expect(counts.has(9999)).toBe(false);
  });

  it("asks at most 50 at a time", async () => {
    const asked: number[] = [];
    server.use(
      http.get(`${API}/stories/counts`, ({ request }) => {
        const ids = new URL(request.url).searchParams.get("ids")!.split(",");
        asked.push(ids.length);
        return HttpResponse.json({ items: [] });
      }),
    );
    await getStoryCounts(Array.from({ length: 120 }, (_, index) => index + 1));
    expect(asked.sort((a, b) => b - a)).toEqual([50, 50, 20]);
  });

  it("an API without it (older, or down) changes nothing", async () => {
    server.use(http.get(`${API}/stories/counts`, () => HttpResponse.json({ error: { code: "not_found" } }, { status: 404 })));
    expect((await getStoryCounts([1, 2])).size).toBe(0);
  });
});

describe("cards show the live numbers once the page has loaded", () => {
  it("one request for every story on the page, then the Importa and comment numbers in place", async () => {
    let requests = 0;
    server.use(
      http.get(`${API}/stories/counts`, ({ request }) => {
        requests += 1;
        const ids = new URL(request.url).searchParams.get("ids")!.split(",").map(Number);
        return HttpResponse.json({ items: ids.map((id) => ({ id, storyId: id, importa: id * 10, importance: 0.5, comments: id })) });
      }),
    );
    wrap(
      <>
        <ImportaButton id={7} title="Sete" importa={1} importance={0} />
        <StoryCommentCount id={7} count={0} />
        <ImportaButton id={8} title="Oito" importa={1} importance={0} />
      </>,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: /«Sete»/ })).toHaveTextContent("70"));
    expect(screen.getByRole("button", { name: /«Oito»/ })).toHaveTextContent("80");
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText("comentários")).toBeInTheDocument();
    expect(requests).toBe(1);
  });

  it("a mark the reader just made wins over a count that arrives after it", async () => {
    let answer: () => void = () => {};
    server.use(
      http.get(`${API}/stories/counts`, async () => {
        await new Promise<void>((resolve) => (answer = resolve));
        return HttpResponse.json({ items: [{ id: 9, storyId: 9, importa: 3, importance: 0.1, comments: 0 }] });
      }),
    );
    wrap(<ImportaButton id={9} title="Nove" importa={3} importance={0} />);
    // The reader's mark answered first.
    applyImportaAnswer(9, { importa: 4, importance: 0.2, mine: 1 });
    answer();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("button", { name: /«Nove»/ })).toHaveTextContent("4");
  });
});
