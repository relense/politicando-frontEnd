import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { LastVoteBox, PartyVotes } from "@/components/LastVoteBox";
import { mapInitiative } from "@/lib/api/mappers";
import { initiativeSchema } from "@/lib/api/schemas";
import type { Initiative } from "@/lib/types";
import { API, handlers } from "@/mocks/handlers";
import { initiatives } from "@/mocks/parliamentFixtures";

const base = initiatives[0]!;
const withVote = (lastVote: unknown) => mapInitiative(initiativeSchema.parse({ ...base, lastVote }));

const vote = {
  date: "2026-12-10",
  phase: "Votação na generalidade",
  result: "Rejeitado",
  unanimous: false,
  favor: [
    { party: "livre", acronym: "L", count: null, deputies: 6 },
    { party: "pan", acronym: "PAN", count: null, deputies: 1 },
  ],
  against: [
    { party: "psd", acronym: "PSD", count: null, deputies: 89 },
    { party: "ps", acronym: "PS", count: 1, deputies: 1 },
  ],
  abstention: [{ party: "pcp", count: null, deputies: 3 }],
  absent: [],
};

describe("the last vote on an initiative, by party (GET /initiatives lastVote)", () => {
  it("maps each party's position, with its acronym when the API sends one", () => {
    const { lastVote } = withVote(vote);
    expect(lastVote?.favor).toEqual([
      { partySlug: "livre", acronym: "L", count: null },
      { partySlug: "pan", acronym: "PAN", count: null },
    ]);
    expect(lastVote?.against[1]).toEqual({ partySlug: "ps", acronym: "PS", count: 1 });
    expect(lastVote?.abstention).toEqual([{ partySlug: "pcp", acronym: null, count: null }]);
  });

  it("an API that sends only the result still works: the lists are empty", () => {
    const { lastVote } = withVote({ date: "2026-12-10", phase: null, result: "Aprovado", unanimous: false });
    expect(lastVote).toMatchObject({ result: "Aprovado", favor: [], against: [], abstention: [] });
  });
});

describe("PartyVotes, the box on an initiative's card", () => {
  const acronym = (position: { partySlug: string; acronym?: string | null }) => position.acronym ?? position.partySlug.toUpperCase();
  const box = (initiative: Initiative) => render(<PartyVotes vote={initiative.lastVote!} acronym={acronym} />);

  it("says the result, then who voted for, against and abstained, in one box", () => {
    box(withVote(vote));
    const group = screen.getByRole("group", { name: "Como votaram os partidos" });
    expect(group).toHaveTextContent("Rejeitado");
    expect(screen.getByText("A favor").nextElementSibling).toHaveTextContent("LPAN");
    expect(screen.getByText("Contra").nextElementSibling).toHaveTextContent("PSD1 PS");
    // Without an acronym from the API, the slug in capitals.
    expect(screen.getByText("Abstenção").closest("dt")!.nextElementSibling).toHaveTextContent("PCP");
  });

  it("leaves a position out when no party took it", () => {
    box(withVote({ ...vote, abstention: [] }));
    expect(screen.queryByText("Abstenção")).toBeNull();
  });

  it("without the parties (still loading, or not known), says just the result", () => {
    box(withVote({ date: "2026-12-10", phase: null, result: "Aprovado", unanimous: false }));
    expect(screen.getByRole("group", { name: "Como votaram os partidos" })).toHaveTextContent(/^Aprovado$/);
  });

  it("a unanimous vote says so, without listing every party", () => {
    box(withVote({ ...vote, result: "Aprovado", unanimous: true, favor: vote.favor, against: [], abstention: [] }));
    expect(screen.getByRole("group", { name: "Como votaram os partidos" })).toHaveTextContent("Aprovado por unanimidade");
    expect(screen.queryByText("A favor")).toBeNull();
  });
});

describe("LastVoteBox, when the list sends only the result (an older API)", () => {
  const server = setupServer(...handlers);
  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" });
    // Every card is on the screen.
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(private readonly seen: IntersectionObserverCallback) {}
        observe() {
          this.seen([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
        }
        disconnect() {}
      },
    );
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => {
    server.close();
    vi.unstubAllGlobals();
  });

  // An initiative of the mocks that was voted and not unanimously, as the list of an older API sends it.
  const voted = initiatives.find((item) => item.lastVote && !item.lastVote.unanimous)!;
  const olderApi = () =>
    mapInitiative(
      initiativeSchema.parse({ ...voted, lastVote: { ...voted.lastVote!, favor: undefined, against: undefined, abstention: undefined } }),
    );
  const show = (initiative: Initiative) =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LastVoteBox initiative={initiative} />
      </QueryClientProvider>,
    );

  it("takes the parties from the initiative's page as the card comes into view", async () => {
    show(olderApi());
    expect(await screen.findByText("A favor")).toBeInTheDocument();
  });

  it("when that page fails, the result alone stays", async () => {
    let asked = false;
    server.use(
      http.get(`${API}/initiatives/:id`, () => {
        asked = true;
        return HttpResponse.json({ error: { code: "down", message: "down" } }, { status: 503 });
      }),
    );
    show(olderApi());
    await vi.waitFor(() => expect(asked).toBe(true));
    expect(screen.getByRole("group", { name: "Como votaram os partidos" })).toHaveTextContent(voted.lastVote!.result);
    expect(screen.queryByText("A favor")).toBeNull();
  });

  it("with the lists in the list (today's API), it asks nothing more", async () => {
    let asked = false;
    server.use(
      http.get(`${API}/initiatives/:id`, () => {
        asked = true;
        return HttpResponse.json({}, { status: 500 });
      }),
    );
    show(mapInitiative(initiativeSchema.parse(voted)));
    expect(screen.getByText("A favor")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(asked).toBe(false);
  });
});
