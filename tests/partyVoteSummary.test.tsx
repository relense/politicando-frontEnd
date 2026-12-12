import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { agreementDetail, PartyVoteSummary } from "@/components/PartyVoteSummary";
import { formatNumber } from "@/lib/format";
import type { PartyAgreement, PartyVoteSummary as Summary } from "@/lib/api/partyVotes";

const jpp: PartyAgreement = {
  slug: "jpp",
  acronym: "JPP",
  pct: 60.8,
  compared: 1823,
  from: "2025-06-10",
  to: "2026-12-05",
  both: { favor: 900, against: 120, abstained: 88 },
};
const summary = (extra: Partial<Summary> = {}): Summary => ({
  legislature: "XVII",
  total: 2025,
  favor: 1184,
  against: 282,
  abstention: 550,
  split: 36,
  agreement: [jpp],
  definition: "Duas bancadas concordam quando votam da mesma forma, incluindo quando ambas se abstêm.",
  asOf: "2026-12-09T07:04:11.000Z",
  ...extra,
});

describe("agreementDetail", () => {
  it("says what the agreeing votes are made of, how many were compared and between which days", () => {
    expect(agreementDetail(jpp)).toBe(
      `900 ambos a favor, 120 ambos contra e 88 ambos a abster-se, em ${formatNumber(1823)} votações comparadas (de 10/06/2025 a 05/12/2026)`,
    );
  });
  it("says only how many were compared when an older API sends no breakdown or days", () => {
    expect(agreementDetail({ ...jpp, both: null, from: null, to: null })).toBe(`em ${formatNumber(1823)} votações comparadas`);
  });
});

describe("PartyVoteSummary", () => {
  it("shows the breakdown to screen readers, the method under the chart, and when the data was synced", () => {
    render(<PartyVoteSummary acronym="PS" summary={summary()} href="/partido/ps?ver=votacoes" />);
    expect(screen.getByText(/900 ambos a favor, 120 ambos contra e 88 ambos a abster-se/)).toBeInTheDocument();
    expect(screen.getByText(summary().definition!)).toBeInTheDocument();
    expect(screen.getByText("09/12/2026").closest("p")!.textContent).toBe("Dados atualizados a 09/12/2026");
  });

  it("leaves out the method and the date when the API doesn't send them", () => {
    render(<PartyVoteSummary acronym="PS" summary={summary({ definition: null, asOf: null })} href="/partido/ps?ver=votacoes" />);
    expect(screen.queryByText(/Dados atualizados/)).not.toBeInTheDocument();
    expect(screen.queryByText(/incluindo quando ambas/)).not.toBeInTheDocument();
  });
});
