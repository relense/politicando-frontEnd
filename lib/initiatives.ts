import { formatDate, lisbonDay } from "@/lib/format";
import type { Initiative, InitiativePresidency, PlainStage, Vote } from "./types";

export const initiativePath = (id: number) => `/iniciativas/${id}`;

/** The plain title when there is one, else the official one. */
export const headlineOf = (initiative: Pick<Initiative, "title" | "plain">) => initiative.plain?.title || initiative.title;

/** True when the plain title differs enough from the official one to be worth showing both. */
export const hasPlainTitle = (initiative: Pick<Initiative, "title" | "plain">) =>
  !!initiative.plain?.title && initiative.plain.title.trim() !== initiative.title.trim();

/** How a stage ended without approval, or null while it is still on its way (or approved). */
export type StageEnd = "rejected" | "not_admitted" | "withdrawn" | null;

export type StageProgress = {
  /** The steps of its path: laws go through the President, recommendations stop at the vote. */
  steps: string[];
  /** How many steps are done (0 to steps.length). */
  reached: number;
  /** Set when the path ended without approval; `reached` is then where it stopped. */
  ended: StageEnd;
  /** Vetoed by the President: stopped at the President's step. */
  vetoed: boolean;
};

const LAW_STEPS = ["Entregue", "Em debate", "Votada", "Presidente", "Lei"];
const RECOMMENDATION_STEPS = ["Entregue", "Em debate", "Votada"];

/** Steps completed for each stage, on the path of a law. */
const LAW_REACHED: Record<PlainStage, number> = {
  submitted: 1,
  committee: 2,
  consultation: 2,
  debate: 2,
  approved_in_principle: 2,
  approved: 3,
  awaiting_president: 4,
  vetoed: 4,
  promulgated: 5,
  published: 5,
  rejected: 3,
  not_admitted: 1,
  withdrawn: 1,
};

/**
 * Where an initiative stands on its path, for a small progress bar. Rejected ones stop at the vote, withdrawn
 * and inadmissible ones at the start; for recommendations, "published" just means approved.
 */
export function stageProgress(stage: PlainStage, makesLaw: boolean): StageProgress {
  const steps = makesLaw ? LAW_STEPS : RECOMMENDATION_STEPS;
  const ended: StageEnd = stage === "rejected" || stage === "not_admitted" || stage === "withdrawn" ? stage : null;
  return {
    steps,
    reached: Math.min(steps.length, LAW_REACHED[stage]),
    ended,
    vetoed: makesLaw && stage === "vetoed",
  };
}

/**
 * The colour family of a stage, as on the path of a law: entered, under discussion, approved, with the President,
 * law, and the ends (vetoed or rejected, withdrawn). Each has a CSS colour `--stage-<tone>`.
 */
export type StageTone = "submitted" | "debate" | "approved" | "president" | "law" | "stopped" | "withdrawn";

export function stageTone(stage: PlainStage | null | undefined, makesLaw = true): StageTone {
  switch (stage) {
    case "submitted":
      return "submitted";
    case "committee":
    case "consultation":
    case "debate":
    case "approved_in_principle":
      return "debate";
    case "approved":
      return "approved";
    case "awaiting_president":
      return "president";
    case "promulgated":
    case "published":
      return makesLaw ? "law" : "approved";
    case "vetoed":
    case "rejected":
      return "stopped";
    case "not_admitted":
    case "withdrawn":
      return "withdrawn";
    default:
      return "debate";
  }
}

/** `var(--stage-debate)` and the like, for inline styles. */
export const toneColor = (tone: StageTone) => `var(--stage-${tone})`;

/** The API's phases (`stage` on /initiatives), in the order a law goes through them; `end` for where it stops. */
export const INITIATIVE_STAGES = [
  { key: "submitted", label: "Entregue", tone: "submitted", end: false },
  { key: "debate", label: "Em debate", tone: "debate", end: false },
  { key: "approved", label: "Aprovada", tone: "approved", end: false },
  { key: "president", label: "No Presidente", tone: "president", end: false },
  { key: "published", label: "Lei", tone: "law", end: false },
  { key: "vetoed", label: "Vetada", tone: "stopped", end: true },
  { key: "rejected", label: "Rejeitada", tone: "stopped", end: true },
  { key: "withdrawn", label: "Retirada", tone: "withdrawn", end: true },
] as const satisfies readonly { key: string; label: string; tone: StageTone; end: boolean }[];

export type InitiativeStageKey = (typeof INITIATIVE_STAGES)[number]["key"];

export const PRESIDENCY_LABELS: Record<InitiativePresidency["status"], string> = {
  pending: "À espera do Presidente",
  promulgated: "Promulgada",
  vetoed: "Vetada",
};

/** "Vetada e depois promulgada" when Parliament passed it again after a veto. */
export function presidencyLabel(presidency: InitiativePresidency): string {
  if (presidency.status === "promulgated" && presidency.vetoedAt) return "Vetada e depois promulgada";
  if (presidency.status === "vetoed" && presidency.vetoKind === "unconstitutionality") return "Vetada por inconstitucionalidade";
  return PRESIDENCY_LABELS[presidency.status];
}

/** Every veto, oldest first: the list when the API sends it, else the latest one alone. */
const vetoesOf = (presidency: InitiativePresidency) =>
  presidency.vetoes.length > 0
    ? presidency.vetoes
    : presidency.vetoedAt
      ? [{ date: presidency.vetoedAt, kind: presidency.vetoKind, constitutionalCourt: presidency.constitutionalCourt }]
      : [];

/**
 * A law vetoed and then promulgated, in two sentences: «Vetada a 12-03-2026. O Parlamento voltou a aprová-la e foi
 * promulgada a 03-05-2026.» After a veto a law only comes back to the President if Parliament passes it again
 * (confirmed or changed), so that much is always true. `publishedAt`: the date to use when the Parliament's record
 * skips the promulgation. Null for anything else.
 */
export function vetoNote(presidency: InitiativePresidency, publishedAt: string | null = null): string | null {
  const vetoes = vetoesOf(presidency);
  const last = vetoes.at(-1);
  if (presidency.status !== "promulgated" || !last) return null;
  const date = formatDate(last.date);
  const vetoed =
    vetoes.length > 1
      ? `Vetada ${vetoes.length} vezes${date ? `, a última a ${date}` : ""}.`
      : `Vetada${last.kind === "unconstitutionality" ? " por inconstitucionalidade" : ""}${date ? ` a ${date}` : ""}.`;
  const promulgated = formatDate(presidency.promulgatedAt);
  const published = !presidency.promulgationRecorded ? formatDate(publishedAt) : null;
  const then = promulgated
    ? ` e foi promulgada a ${promulgated}.`
    : published
      ? `, foi promulgada e publicada a ${published}.`
      : " e foi promulgada.";
  return `${vetoed} O Parlamento voltou a aprová-la${then}`;
}

/** Parliament's votes after the first veto and up to the promulgation (or today): how it passed the law again. */
export function votesAfterVeto(votes: Vote[], presidency: InitiativePresidency): Vote[] {
  const first = vetoesOf(presidency)[0]?.date?.slice(0, 10);
  if (!first) return [];
  const until = presidency.promulgatedAt?.slice(0, 10) ?? "9999-12-31";
  return votes
    .filter((vote) => vote.date && vote.date.slice(0, 10) > first && vote.date.slice(0, 10) <= until)
    .sort((a, b) => a.date!.localeCompare(b.date!));
}

/**
 * The latest stage's date, and whether it's still to come. The Parliament records some stages ahead with the day it
 * scheduled them (the OE2027's specialty debate: 23 Nov, one of its days), and that day can move with the schedule.
 * So: after today (Lisbon), «Marcada para»; from that day on, simply the stage's date («Atualizada a»).
 */
// `now` defaults to the clock: it only decides whether a day has come, so a re-render can't change the answer except
// across midnight, and server and browser agree.
export function stageDate(phaseDate: string | null | undefined, now: number = Date.now()): { date: string; scheduled: boolean } | null {
  if (!phaseDate) return null;
  const today = lisbonDay(new Date(now).toISOString());
  return { date: phaseDate, scheduled: today !== null && phaseDate.slice(0, 10) > today };
}
