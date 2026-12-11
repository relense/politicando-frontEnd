import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DeputyVotes } from "@/components/DeputyVotes";
import type { DeputyVotesPage } from "@/lib/types";

const page = (caucus: DeputyVotesPage["summary"]["caucus"]): DeputyVotesPage => ({
  summary: { favor: 1449, against: 292, abstention: 568, absent: 0, unknown: 30, brokeRanks: 7, caucus },
  votes: [],
  nextCursor: null,
  asOf: null,
});

const show = (initial: DeputyVotesPage) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DeputyVotes deputyId={1} group="PS" initialPage={initial} />
    </QueryClientProvider>,
  );

describe("DeputyVotes: «contra a bancada», over the individual records only", () => {
  it("says how many of the recorded votes went against the group", () => {
    show(page({ recorded: 9, inferred: 2317, against: 7 }));
    expect(screen.getByText("Contra a bancada em 7 de 9 votos com registo individual.")).toBeInTheDocument();
  });

  it("says nothing when no vote has an individual record, or the API doesn't send the count", () => {
    show(page({ recorded: 0, inferred: 2326, against: 0 }));
    expect(screen.queryByText(/contra a bancada/i)).not.toBeInTheDocument();
    show(page(null));
    expect(screen.queryByText(/contra a bancada/i)).not.toBeInTheDocument();
  });
});
