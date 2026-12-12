import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VotesBoardBox } from "@/components/VoteDiscussion";
import { formatNumber } from "@/lib/format";
import type { ThreadSummary } from "@/lib/api/forums";

const thread = (id: number, title: string, replyCount: number) => ({ id, title, replyCount, link: null }) as unknown as ThreadSummary;

describe("VotesBoardBox: the «Votações» board on /previsoes", () => {
  it("shows a thread's reply count only when it has replies, never a bare 0", () => {
    render(
      <VotesBoardBox threads={[thread(1, "Passa ou chumba? Proposta A", 0), thread(2, "Passa ou chumba? Proposta B", 1234)]} open={[]} />,
    );
    const [quiet, busy] = screen.getAllByRole("listitem");
    expect(quiet!.textContent).not.toMatch(/\d/);
    expect(busy!.textContent).toContain(formatNumber(1234));
  });
});
