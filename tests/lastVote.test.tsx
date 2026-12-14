import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PartyVotes } from "@/components/LastVoteBox";
import { mapInitiative } from "@/lib/api/mappers";
import { initiativeSchema } from "@/lib/api/schemas";
import type { Initiative } from "@/lib/types";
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
