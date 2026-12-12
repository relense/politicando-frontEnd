import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getBudgetProposal, getBudgetProposals, getBudgets, getBudgetSummary } from "@/lib/api/budget";
import { tagsFor } from "@/lib/api/cacheTags";
import { API, handlers } from "@/mocks/handlers";
import { ApiError } from "@/lib/api/client";

const server = setupServer(...handlers);
beforeAll(() => server.listen());
afterAll(() => server.close());

describe("the State Budget API (docs/budget-api.md)", () => {
  it("is cached under its own tag, refreshed when the parliament's file changes", () => {
    expect(tagsFor("/budget/2027/proposals?result=pending")).toEqual(["budget"]);
  });

  it("lists the Budgets, newest first, each with its own bill and its headline votes", async () => {
    const budgets = await getBudgets();
    expect(budgets?.items.map((item) => item.year)).toEqual([2027, 2026, 2005]);
    const current = budgets!.items[0]!;
    expect(current.bills[0]).toMatchObject({ initiativeId: 377352, status: "in_progress" });
    expect(current.bills[0]!.votes[0]).toMatchObject({ phase: "Votação na generalidade", result: "Aprovado" });
    expect(current.bills[0]!.votes[0]!.favor.map((entry) => entry.partySlug)).toEqual(["psd", "cds-pp"]);
    // Before 2006: the bill only, no proposals.
    expect(budgets!.items[2]).toMatchObject({ proposals: 0, syncedAt: null });
  });

  it("a bill's vote taken from the news before the parliament publishes it is marked provisional, with its source", async () => {
    const budgets = await getBudgets();
    const [general, final] = budgets!.items[1]!.bills[0]!.votes;
    expect(general).toMatchObject({ provisional: false, source: null });
    expect(final).toMatchObject({
      phase: "Votação final global",
      provisional: true,
      source: { name: "Jornal de Exemplo", url: "https://exemplo.pt/orcamento-aprovado" },
    });
  });

  it("maps a proposal: authors, votes per party, a deputy apart, the official PDF", async () => {
    const proposal = await getBudgetProposal(2027, 28301);
    expect(proposal).toMatchObject({
      number: "1260C",
      result: "approved",
      topics: ["IRS"],
      documentUrl: "https://example.com/oe/28301.pdf",
    });
    expect(proposal!.authors.parties.map((party) => party.acronym)).toEqual(["PSD"]);
    const lines = proposal!.votes[0]!.parties;
    expect(lines[0]).toMatchObject({ party: { slug: "psd" }, deputy: null, vote: "favor" });
    expect(lines.find((line) => line.deputy)).toMatchObject({ deputy: "Rui Valadares", vote: "against" });
    expect(await getBudgetProposal(2027, 1)).toBeNull();
  });

  it("«O que muda»: the plain summary when written, marked when a model wrote it; null until then", async () => {
    expect((await getBudgetProposal(2027, 28301))?.plain).toEqual({
      summary: "Muda os escalões do IRS Jovem para quem tem até 35 anos.",
      automatic: true,
      updatedAt: expect.any(String),
    });
    expect((await getBudgetProposal(2027, 28302))?.plain).toBeNull();
  });

  it("«Nas notícias» and «O que disseram»: only on the single proposal, newest first; empty until the backend fills them", async () => {
    const proposal = await getBudgetProposal(2027, 28301);
    expect(proposal!.news.map((item) => item.id)).toEqual([100, 98]);
    expect(proposal!.news[0]).toMatchObject({ source: expect.any(String), url: "https://example.com/noticia/100" });
    // Outlets' titles come HTML-encoded, as on the feed: decoded, shown as text.
    expect(proposal!.news[0]!.title).toContain("o orçamento & a saúde");
    expect(proposal!.statements[0]!.articleTitle).toContain("& a saúde");
    expect(proposal!.statements[0]).toMatchObject({ party: { slug: "psd", acronym: "PSD" }, speaker: "Rui Valadares", articleId: 100 });
    // No speaker: the party itself said it.
    expect(proposal!.statements[1]).toMatchObject({ party: { slug: "ps" }, speaker: null });
    expect(await getBudgetProposal(2027, 28302)).toMatchObject({ news: [], statements: [] });
    // The list sends only «O que muda».
    const page = await getBudgetProposals(2027, { q: "irs" });
    expect(page.items[0]).toMatchObject({ news: [], statements: [] });
  });

  it("tolerates broken news or statements: a bad item is left out, a bad list reads as none", async () => {
    const { mapBudgetProposal } = await import("@/lib/api/budget");
    const raw = await fetchRaw();
    const good = { id: 7, title: "Uma notícia", source: "Jornal", url: "javascript:alert(1)", publishedAt: "2026-11-20T10:00:00Z" };
    const mapped = mapBudgetProposal({
      ...raw,
      news: [good, { title: "sem id" }],
      statements: [
        { party: null, speaker: null, text: "Disse.", articleId: 7, articleTitle: "T", source: "Jornal", publishedAt: null },
        { text: 3 },
      ],
    });
    expect(mapped.news).toEqual([{ ...good, url: null }]);
    expect(mapped.statements).toHaveLength(1);
    expect(mapBudgetProposal({ ...raw, news: "x", statements: { a: 1 } })).toMatchObject({ news: [], statements: [] });
  });

  it("filters: still to vote is pending and sent to the plenary, together", async () => {
    const page = await getBudgetProposals(2027, { result: ["pending", "sent_to_plenary"] });
    expect(page.items.map((item) => item.result).sort()).toEqual(["pending", "pending", "sent_to_plenary"]);
    expect(page.total).toBe(3);
    const irs = await getBudgetProposals(2027, { q: "irs", party: "psd" });
    expect(irs.items.map((item) => item.id)).toEqual([28301]);
  });

  it("the summary: the parties' votes on others, the topics and the schedule of sessions to come", async () => {
    const summary = await getBudgetSummary(2027);
    expect(summary?.parties[0]).toMatchObject({ party: { slug: "psd" } });
    expect(summary?.parties[0]!.votesOnOthers.favor).toBeGreaterThan(0);
    expect(summary?.schedule.length).toBeGreaterThan(0);
    expect(summary?.schedule[0]).toMatchObject({ kind: "committee", allDay: false, stage: "committee", started: true });
    expect(summary?.schedule.find((item) => item.stage === "final_vote")).toMatchObject({ started: false, endsAt: null });
    expect(await getBudgetSummary(1999)).toBeNull();
  });

  it("the voting scripts: the days ahead on the summary, and each proposal's planned days with its place and script", async () => {
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
    const summary = await getBudgetSummary(2027);
    expect(summary?.votingDays[0]).toEqual({ date: today, venue: "committee", proposals: 4, pending: 2 });
    expect(summary?.votingDays[1]).toMatchObject({ venue: "plenary", proposals: 1, pending: 1 });
    // Not on a day's summary.
    expect((await getBudgetSummary(2027, { votedFrom: today, votedTo: today }))?.votingDays).toEqual([]);
    const planned = await getBudgetProposals(2027, { scheduledOn: today, sort: "scheduled" });
    expect(planned.items.map((item) => item.id)).toEqual([28301, 28302, 28306, 28308]);
    expect(planned.items[2]!.scheduled).toEqual([
      { date: today, venue: "committee", position: 3, scriptUrl: "https://example.com/oe/guiao-comissao.pdf" },
    ]);
  });

  it("tolerates a broken planned day: left out; a script that isn't a web link reads as none; an older API sends no days", async () => {
    const { mapBudgetProposal } = await import("@/lib/api/budget");
    const raw = await fetchRaw();
    const mapped = mapBudgetProposal({
      ...raw,
      scheduled: [
        { date: "2026-11-23", venue: "committee", position: 4, scriptUrl: "javascript:alert(1)" },
        { date: "2026-11-24", venue: "somewhere" },
        { venue: "plenary" },
      ],
    });
    expect(mapped.scheduled).toEqual([{ date: "2026-11-23", venue: "committee", position: 4, scriptUrl: null }]);
    expect(mapBudgetProposal({ ...raw, scheduled: undefined }).scheduled).toEqual([]);
    expect(mapBudgetProposal({ ...raw, scheduled: "x" }).scheduled).toEqual([]);
  });

  it("tolerates what an older or newer API sends: an unknown result or vote reads as unknown, not as a crash", async () => {
    const { mapBudgetProposal } = await import("@/lib/api/budget");
    const raw = {
      ...(await fetchRaw()),
      result: "something_new",
      votes: [{ votedOn: "2026-11-19", parties: [{ party: null, group: "Não Inscrito", deputy: "Ana Lopes", vote: "maybe" }] }],
    };
    const mapped = mapBudgetProposal(raw);
    expect(mapped.result).toBe("unclear");
    expect(mapped.votes[0]!.parties[0]).toMatchObject({ party: null, vote: null });
    expect(mapped.votes[0]!.ambiguous).toBe(false);
  });
});

async function fetchRaw() {
  const response = await fetch("http://localhost/api/v2/budget/2027/proposals/28302");
  return response.json();
}

describe("a malformed proposal from the API", () => {
  it("is left out of a list, the others still shown", async () => {
    const good = await fetchRaw();
    server.use(
      http.get(`${API}/budget/2027/proposals`, () =>
        HttpResponse.json({ items: [good, { id: "not a proposal" }], nextCursor: null, total: 2 }),
      ),
    );
    const page = await getBudgetProposals(2027);
    expect(page.items.map((item) => item.id)).toEqual([good.id]);
  });

  it("alone is an API error, not a crash of another kind", async () => {
    server.use(http.get(`${API}/budget/2027/proposals/1`, () => HttpResponse.json({ id: "not a proposal" })));
    await expect(getBudgetProposal(2027, 1)).rejects.toBeInstanceOf(ApiError);
  });
});
