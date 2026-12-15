"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { getGovernmentMember } from "@/lib/api/client";
import { formatLongDate } from "@/lib/format";
import { durationLabel } from "@/lib/history";
import { toneColor, type StageTone } from "@/lib/initiatives";
import { partyColor } from "@/lib/parliament";
import type { ExplanationSource, Government, GovernmentMember, Party } from "@/lib/types";
import { aiSummariesNote, ROLE_PATHS } from "@/lib/governmentExplained";
import { HowAGovernmentIsBorn, WhoIsWho } from "./GovernmentExplainer";
import { GovernmentPortrait } from "./GovernmentPortrait";
import { Duties, ExplanationNote, OneLiner, TitleNote } from "./GovernmentRole";

type Props = {
  government: Government;
  parties: Party[];
  /** The member from the address (?membro=), if any; unknown ids are ignored. */
  initialMember: string | null;
  /** Today, as YYYY-MM-DD, for the time in office. */
  today: string;
  /** The page title, in the left column, so the card beside it starts level with it. */
  header?: ReactNode;
};

/** A minister's place in the Council of Ministers, with the team that works with them and what the ministry does. */
export type CouncilSeat = {
  member: GovernmentMember;
  area: string;
  ministry: string;
  secretaries: GovernmentMember[];
  /** «Trata de …»; null when not written yet. */
  summary: string | null;
  source: ExplanationSource | null;
  aiGenerated: boolean;
};

/** Who sits in the Council of Ministers, in protocol order: the Prime Minister, then each minister with their secretaries of State. */
export function councilSeats(government: Government): CouncilSeat[] {
  const seats: CouncilSeat[] = [];
  const pm = government.primeMinister;
  if (pm) {
    const own = government.ministries.find((ministry) => ministry.minister?.id === pm.id);
    seats.push({
      member: pm,
      area: own?.area ?? "primeiro-ministro",
      ministry: "Primeiro-Ministro",
      secretaries: own?.secretaries ?? [],
      summary: own?.summary ?? null,
      source: own?.source ?? null,
      aiGenerated: own?.aiGenerated ?? false,
    });
  }
  for (const ministry of government.ministries) {
    if (ministry.minister?.kind === "minister") {
      seats.push({
        member: ministry.minister,
        area: ministry.area,
        ministry: ministry.name,
        secretaries: ministry.secretaries,
        summary: ministry.summary,
        source: ministry.source,
        aiGenerated: ministry.aiGenerated,
      });
    }
  }
  return seats;
}

const ABBREVIATIONS: Record<string, string> = {
  "negocios-estrangeiros": "NE",
  "assuntos-parlamentares": "AP",
  "administracao-interna": "MAI",
};
const SMALL_WORDS = new Set(["da", "de", "do", "das", "dos", "e", "a", "o"]);

/** "FIN" for Finanças: a short badge for each ministry, with the usual initials where there are some. */
export function ministryBadge(area: string, name: string): string {
  if (ABBREVIATIONS[area]) return ABBREVIATIONS[area]!;
  const word = name.split(/[\s,]+/).find((item) => item && !SMALL_WORDS.has(item.toLowerCase())) ?? name;
  return word.normalize("NFD").replace(/[̀-ͯ]/g, "").slice(0, 3).toUpperCase();
}

const TONES: StageTone[] = ["submitted", "law", "debate", "president", "approved", "stopped"];
const tinted = (tone: StageTone, amount = 14) => ({
  color: toneColor(tone),
  backgroundColor: `color-mix(in srgb, ${toneColor(tone)} ${amount}%, transparent)`,
});
const firstName = (name: string) => name.split(/\s+/)[0] ?? name;
/** "Ana", "Ana e Rui", "Ana, Rui e Inês". */
const listNames = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`);

type Filter = "all" | "ministers" | "secretaries";

/**
 * The Government at a glance: a few figures, the Prime Minister, a card per ministry with its team, and beside them a
 * card with whoever was pressed. Below, every member in one table that can be searched.
 */
export function GovernmentView({ government, parties, initialMember, today, header }: Props) {
  const seats = useMemo(() => councilSeats(government), [government]);
  const known = (id: string | null) =>
    id && seats.some((seat) => seat.member.id === id || seat.secretaries.some((s) => s.id === id)) ? id : null;
  const [chosen, setChosen] = useState<string | null>(() => known(initialMember));
  const panelRef = useRef<HTMLDivElement>(null);
  const partyOf = (slug: string | null) => (slug ? (parties.find((party) => party.slug === slug) ?? null) : null);

  function choose(id: string | null) {
    setChosen(id);
    // Keeps the choice in the address so it can be shared, without a history entry per click.
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("membro", id);
    else url.searchParams.delete("membro");
    window.history.replaceState(window.history.state, "", url);
    // On a phone the card is below the ministries, so bring it into view.
    if (id && !window.matchMedia("(min-width: 1280px)").matches) {
      // After the render that shows the card, which is hidden on a phone while nothing is chosen.
      requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  // The ministry that is lit: the member's own, or their minister's for a secretary of State.
  const seatIndex = seats.findIndex((item) => item.member.id === chosen || item.secretaries.some((s) => s.id === chosen));
  const seat = seatIndex >= 0 ? seats[seatIndex]! : null;
  const member = seat ? (seat.member.id === chosen ? seat.member : seat.secretaries.find((s) => s.id === chosen)!) : null;

  const pmSeat = seats[0]?.member.kind === "prime_minister" ? seats[0] : null;
  const ministerSeats = seats.filter((item) => item.member.kind === "minister");
  const secretaries = seats.reduce((sum, item) => sum + item.secretaries.length, 0);
  const toneOf = (area: string) =>
    TONES[
      Math.max(
        0,
        ministerSeats.findIndex((item) => item.area === area),
      ) % TONES.length
    ]!;
  const empty = government.ministries.filter((ministry) => !ministry.minister);

  const ministersElected = ministerSeats.filter((item) => item.member.deputyId !== null || item.member.partySource === "deputy").length;
  // The figures, in one line (the owner's design): what readers come for is below them.
  const stats = [
    ...(government.startDate ? [{ value: durationLabel(government.startDate, today), label: "em funções" }] : []),
    { value: String(ministerSeats.length), label: ministerSeats.length === 1 ? "ministro" : "ministros" },
    { value: String(secretaries), label: secretaries === 1 ? "secretário de Estado" : "secretários de Estado" },
    {
      value: `${ministersElected} dos ${ministerSeats.length}`,
      label: `ministros ${ministersElected === 1 ? "foi eleito deputado" : "foram eleitos deputados"}`,
    },
  ];

  return (
    <>
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          {header}
          <ul aria-label="O Governo em números" className="mb-8 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
            {stats.map((stat) => (
              <li key={stat.label}>
                <b className="text-ink tabular-nums">{stat.value}</b> {stat.label}
              </li>
            ))}
          </ul>
          <HowAGovernmentIsBorn />
          <WhoIsWho counts={{ prime_minister: pmSeat ? 1 : 0, minister: ministerSeats.length, secretary_of_state: secretaries }} />
          {pmSeat && (
            <button
              type="button"
              onClick={() => choose(chosen === pmSeat.member.id ? null : pmSeat.member.id)}
              aria-pressed={seat === pmSeat}
              className={`mb-6 flex w-full items-center gap-4 rounded-2xl border p-4 text-left sm:p-5 ${
                seat === pmSeat ? "border-ink bg-surface" : "border-line hover:bg-surface"
              }`}
            >
              <GovernmentPortrait name={pmSeat.member.name} photoUrl={pmSeat.member.photoUrl} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-xs uppercase tracking-widest text-muted">Primeiro-Ministro</span>
                <span className="block text-2xl font-bold leading-tight">{pmSeat.member.name}</span>
                {partyOf(pmSeat.member.partySlug) && <PartyTag party={partyOf(pmSeat.member.partySlug)!} member={pmSeat.member} />}
                <span className="mt-0.5 block font-mono text-[11px] text-muted">
                  Preside ao Conselho de Ministros
                  {pmSeat.member.startDate && ` · desde ${formatLongDate(pmSeat.member.startDate)}`}
                </span>
                {pmSeat.member.summary && (
                  <span className="mt-2 flex gap-2 text-sm leading-snug">
                    <span className="shrink-0 pt-0.5 font-mono text-[11px] font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">
                      O que faz
                    </span>
                    <span>{pmSeat.member.summary}</span>
                  </span>
                )}
              </span>
              <span className="hidden font-mono text-xs font-bold sm:block" aria-hidden="true">
                Ver →
              </span>
            </button>
          )}
          {pmSeat && ROLE_PATHS.prime_minister && (
            <p className="-mt-4 mb-6 text-right">
              <Link href={ROLE_PATHS.prime_minister} className="font-mono text-xs font-bold text-link underline">
                O que faz o Primeiro-Ministro? →
              </Link>
            </p>
          )}

          <h2 className="mb-4 border-b-2 border-ink pb-2 font-mono text-sm font-bold uppercase tracking-widest">
            Ministérios <span className="font-normal normal-case tracking-normal text-muted">· por ordem protocolar</span>
          </h2>
          <p className="mb-4 flex flex-wrap gap-x-3 gap-y-1 rounded-xl border border-line bg-surface p-3 text-sm leading-relaxed">
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">
              Ordem protocolar
            </span>
            <span>
              A ordem oficial de precedência: quem fala primeiro ou onde se senta numa cerimónia. Não quer dizer que um ministro mande
              noutro: todos respondem ao Primeiro-Ministro.
            </span>
          </p>
          <ul aria-label="Ministérios" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ministerSeats.map((item) => {
              const tone = toneOf(item.area);
              const active = seat === item;
              const ofState = /Ministr[oa] de Estado/i.test(item.member.title);
              return (
                <li key={item.area}>
                  <button
                    type="button"
                    onClick={() => choose(chosen === item.member.id ? null : item.member.id)}
                    aria-pressed={active}
                    className={`flex h-full w-full flex-col rounded-2xl border p-4 text-left ${active ? "bg-surface" : "border-line hover:bg-surface"}`}
                    style={active ? { borderColor: toneColor(tone) } : undefined}
                  >
                    <span className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-lg px-1.5 font-mono text-[11px] font-bold"
                        style={tinted(tone, 18)}
                      >
                        {ministryBadge(item.area, item.ministry)}
                      </span>
                      <span className="min-w-0 pt-1 font-bold leading-snug">{item.ministry}</span>
                    </span>
                    {item.summary && <span className="mt-2 text-sm leading-snug text-muted">{item.summary}</span>}
                    <span className="mt-3 flex items-center gap-2.5">
                      <GovernmentPortrait name={item.member.name} photoUrl={item.member.photoUrl} size="sm" />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold leading-snug">{item.member.name}</span>
                        {ofState && (
                          <span className="mt-0.5 inline-block rounded-full bg-surface px-2 py-0.5 font-mono text-[10px] text-muted">
                            {item.member.gender === "F" ? "Ministra de Estado" : "Ministro de Estado"}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="mt-auto pt-4">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-[11px] text-muted">
                          {item.secretaries.length === 0
                            ? "Sem secretários de Estado"
                            : `${item.secretaries.length} ${item.secretaries.length === 1 ? "secretário" : "secretários"} de Estado`}
                        </span>
                        <span aria-hidden="true" className="shrink-0 font-mono text-[11px] font-bold" style={{ color: toneColor(tone) }}>
                          Ver equipa →
                        </span>
                      </span>
                      {item.secretaries.length > 0 && (
                        <span className="mt-2 flex min-w-0 items-center gap-2">
                          <span aria-hidden="true" className="flex shrink-0 -space-x-2">
                            {item.secretaries.slice(0, 4).map((secretary) => (
                              <span key={secretary.id} className="rounded-full ring-2 ring-paper">
                                <GovernmentPortrait name={secretary.name} photoUrl={secretary.photoUrl} size="xs" />
                              </span>
                            ))}
                          </span>
                          <span className="min-w-0 truncate text-xs text-muted">
                            {listNames(item.secretaries.map((s) => firstName(s.name)))}
                          </span>
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {empty.length > 0 && (
            <p className="mt-3 font-mono text-xs text-muted">
              Sem ministro em funções: {empty.map((ministry) => ministry.name).join(", ")}.
            </p>
          )}
          <LawNote seats={ministerSeats} />
        </div>

        {/* On a phone the card sits below the ministries; the empty invitation is left out there. */}
        <div ref={panelRef} className={`scroll-mt-20 xl:block ${seat ? "" : "hidden"}`}>
          <div className="no-scrollbar xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:overflow-x-hidden xl:overscroll-contain">
            {seat && member ? (
              <MemberCard
                key={member.id}
                member={member}
                seat={seat}
                order={seatIndex + 1}
                tone={seat === pmSeat ? "president" : toneOf(seat.area)}
                party={partyOf(member.partySlug)}
                head={pmSeat?.member ?? null}
                onChoose={choose}
                onClose={() => choose(null)}
              />
            ) : (
              <div className="flex min-h-[18rem] flex-col items-center justify-center rounded-2xl border border-dashed border-line p-6 text-center text-muted">
                <p className="font-bold text-ink">Carrega num ministério</p>
                <p className="mt-1 text-sm">para ver quem o dirige, o que faz e quem trabalha com essa pessoa.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <MembersTable seats={seats} partyOf={partyOf} />
    </>
  );
}

/** One member: who they are, a short bio, and for a minister the secretaries of State who work with them. */
function MemberCard({
  member,
  seat,
  order,
  tone,
  party,
  head,
  onChoose,
  onClose,
}: {
  member: GovernmentMember;
  seat: CouncilSeat;
  /** The minister's place in protocol order, the Prime Minister first. */
  order: number;
  tone: StageTone;
  party: Party | null;
  /** The Prime Minister, whom every minister answers to. */
  head: GovernmentMember | null;
  onChoose: (id: string) => void;
  onClose: () => void;
}) {
  const detail = useQuery({ queryKey: ["government-member", member.id], queryFn: () => getGovernmentMember(member.id) });
  const secretary = member.kind === "secretary_of_state";
  const titleId = `membro-${member.id}`;
  const [tab, setTab] = useState<"role" | "person">("role");
  const tabId = (key: string) => `${titleId}-${key}`;
  const role = detail.data?.role ?? null;
  const answersTo = secretary ? seat.member : member.kind === "minister" ? head : null;

  return (
    <section
      aria-labelledby={titleId}
      className="flex max-h-[inherit] flex-col overflow-hidden rounded-2xl border border-t-4 border-line bg-paper"
      style={{ borderTopColor: toneColor(tone) }}
    >
      <div className="flex items-center justify-between gap-2 px-5 pt-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 font-mono text-xs text-muted">
          {secretary ? (
            <button type="button" onClick={() => onChoose(seat.member.id)} className="hover:text-ink hover:underline">
              ← {seat.ministry}
            </button>
          ) : (
            <>
              <span className="rounded-full px-2 py-0.5 font-bold" style={tinted(tone)}>
                {seat.ministry}
              </span>
              <span>{order}.º na ordem protocolar</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="-mr-2 flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 fill-none stroke-current stroke-2">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      {/* Long content scrolls inside the card, so it never grows past the screen. */}
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        <div className="mt-3 flex items-center gap-4">
          <GovernmentPortrait name={member.name} photoUrl={member.photoUrl} size="md" />
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-bold leading-tight">
              {member.name}
            </h2>
            <p className="text-sm text-muted">{member.title}</p>
          </div>
        </div>
        <div role="tablist" aria-label="Ver" className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-line p-1">
          {(
            [
              ["role", "O cargo"],
              ["person", "A pessoa"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={tabId(`tab-${key}`)}
              aria-selected={tab === key}
              aria-controls={tabId(`panel-${key}`)}
              onClick={() => setTab(key)}
              className={`h-10 rounded-lg text-sm font-bold ${tab === key ? "bg-surface text-ink" : "text-muted hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "role" ? (
          <div role="tabpanel" id={tabId("panel-role")} aria-labelledby={tabId("tab-role")} className="mt-4 grid gap-4">
            {role?.oneLiner || member.summary ? (
              <OneLiner text={(role?.oneLiner ?? member.summary)!} label="Em poucas palavras" />
            ) : detail.isPending ? (
              <p className="text-sm text-muted">A carregar…</p>
            ) : (
              <p className="text-sm text-muted">Ainda não temos a explicação deste cargo.</p>
            )}
            {role && role.duties.length > 0 && (
              <div>
                <h3 className="mb-2 font-mono text-[11px] font-bold uppercase tracking-widest text-muted">No dia a dia</h3>
                <Duties duties={role.duties} layout="list" />
              </div>
            )}
            {role?.titleNote && (
              <div className="border-t border-line pt-3">
                <TitleNote title={role.title} note={role.titleNote} />
              </div>
            )}
            {role && <ExplanationNote source={role.source} aiGenerated={role.aiGenerated} />}

            {!secretary && seat.secretaries.length > 0 && (
              <div className="border-t border-line pt-3">
                <h3 className="mb-1 font-mono text-[11px] font-bold uppercase tracking-widest text-muted">
                  A equipa{" "}
                  <span className="font-normal normal-case tracking-normal">· {seat.secretaries.length} secretários de Estado</span>
                </h3>
                <ul>
                  {seat.secretaries.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onChoose(item.id)}
                        className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg p-2 text-left hover:bg-surface"
                      >
                        <GovernmentPortrait name={item.name} photoUrl={item.photoUrl} size="sm" />
                        <span className="min-w-0">
                          <span className="block text-sm font-bold leading-snug">{item.name}</span>
                          <span className="block text-xs text-muted">{item.summary ?? item.title}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {answersTo && (
              <p className="flex flex-wrap items-baseline gap-x-3 border-t border-line pt-3 text-sm">
                <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted">Responde a</span>
                <span className="font-bold">
                  {answersTo.name}, {answersTo.kind === "prime_minister" ? "Primeiro-Ministro" : answersTo.title}
                </span>
              </p>
            )}
          </div>
        ) : (
          <div role="tabpanel" id={tabId("panel-person")} aria-labelledby={tabId("tab-person")} className="mt-4">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {member.startDate && (
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-muted">Em funções desde</dt>
                  <dd className="font-bold">{formatLongDate(member.startDate)}</dd>
                </div>
              )}
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-wider text-muted">Partido</dt>
                <dd className="font-bold">
                  {party ? (
                    <PartyTag party={party} member={member} />
                  ) : member.independent ? (
                    "Independente"
                  ) : (
                    <span className="font-normal text-muted">Não publicado</span>
                  )}
                </dd>
              </div>
            </dl>
            <div className="mt-4 border-t border-line pt-4 text-sm leading-relaxed">
              {detail.isPending ? (
                <p className="text-muted">A carregar a biografia…</p>
              ) : detail.isError || detail.data.bio.length === 0 ? (
                <p className="text-muted">Sem biografia publicada.</p>
              ) : (
                detail.data.bio.slice(0, 2).map((paragraph) => (
                  <p key={paragraph} className="mb-2">
                    {paragraph}
                  </p>
                ))
              )}
            </div>
          </div>
        )}

        <Link
          href={`/governo/${member.id}`}
          className="mt-5 flex h-11 items-center justify-center rounded-xl bg-ink text-sm font-bold text-paper hover:opacity-90"
        >
          Abrir página completa
        </Link>
      </div>
    </section>
  );
}

/** Under the ministries: that AI wrote the «Trata de» lines, and from which law (each ministry's article is on its page). */
function LawNote({ seats }: { seats: CouncilSeat[] }) {
  const explained = seats.filter((seat) => seat.summary);
  // Secretaries of state's lines (in the table and the side card) come from their delegation orders.
  const withSecretaries = seats.some((seat) => seat.secretaries.some((secretary) => secretary.summary));
  if (explained.length === 0 && !withSecretaries) return null;
  const law = explained.find((seat) => seat.source?.url)?.source ?? null;
  return (
    <p className="mt-3 font-mono text-[11px] leading-relaxed text-muted">
      {(explained.some((seat) => seat.aiGenerated) || withSecretaries) && (
        <>«Trata de» e «O que faz»: {aiSummariesNote(withSecretaries)} </>
      )}
      {law?.url && (
        <a href={law.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-ink">
          Ler a lei orgânica
          <span className="sr-only"> (abre num novo separador)</span>
        </a>
      )}
    </p>
  );
}

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "ministers", label: "Ministros" },
  { key: "secretaries", label: "Secretários de Estado" },
];

const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Everyone in the Government in one table, searchable by name, post or ministry. */
function MembersTable({ seats, partyOf }: { seats: CouncilSeat[]; partyOf: (slug: string | null) => Party | null }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const rows = seats.flatMap((seat) => [
    { member: seat.member, ministry: seat.ministry, minister: true },
    ...seat.secretaries.map((member) => ({ member, ministry: seat.ministry, minister: false })),
  ]);
  const counts = {
    all: rows.length,
    ministers: rows.filter((row) => row.minister).length,
    secretaries: rows.filter((row) => !row.minister).length,
  };
  const needle = fold(query.trim());
  const shown = rows.filter(
    (row) =>
      (filter === "all" || (filter === "ministers") === row.minister) &&
      (!needle || fold(`${row.member.name} ${row.member.title} ${row.ministry} ${row.member.summary ?? ""}`).includes(needle)),
  );

  return (
    <section aria-labelledby="todos-membros" className="mt-12">
      <h2 id="todos-membros" className="mb-4 border-b-2 border-ink pb-2 font-mono text-sm font-bold uppercase tracking-widest">
        Todos os membros do Governo
      </h2>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Procurar por nome, cargo ou o que faz"
          aria-label="Procurar membro do Governo"
          className="h-10 min-w-0 flex-1 rounded-full border border-line bg-paper px-4 text-sm sm:max-w-sm"
        />
        <div role="group" aria-label="Mostrar" className="flex flex-wrap gap-1.5">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={filter === item.key}
              onClick={() => setFilter(item.key)}
              className={`h-9 rounded-full border px-3 font-mono text-xs font-bold ${
                filter === item.key ? "border-ink bg-ink text-paper" : "border-line hover:bg-surface"
              }`}
            >
              {item.label} <span className="font-normal opacity-70">{counts[item.key]}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">Ninguém com esse nome ou cargo.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line font-mono text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th scope="col" className="py-2 pr-3 font-normal">
                Nome e cargo
              </th>
              <th scope="col" className="hidden py-2 pr-3 font-normal lg:table-cell">
                O que faz
              </th>
              <th scope="col" className="hidden py-2 pr-3 font-normal md:table-cell">
                Ministério
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                Partido
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((row) => {
              const party = partyOf(row.member.partySlug);
              return (
                <tr key={row.member.id}>
                  <td className="py-2.5 pr-3">
                    <Link href={`/governo/${row.member.id}`} className="group flex items-center gap-3">
                      <GovernmentPortrait name={row.member.name} photoUrl={row.member.photoUrl} size="sm" />
                      <span className="min-w-0">
                        <span className="block font-bold leading-snug group-hover:underline">{row.member.name}</span>
                        <span className="block text-xs text-muted">{row.member.title}</span>
                        {/* Narrower screens have no column for it: it goes under the post. */}
                        {row.member.summary && <span className="mt-0.5 block text-xs lg:hidden">{row.member.summary}</span>}
                      </span>
                    </Link>
                  </td>
                  <td className="hidden py-2.5 pr-3 lg:table-cell">{row.member.summary ?? <span className="text-muted">—</span>}</td>
                  <td className="hidden py-2.5 pr-3 text-muted md:table-cell">{row.ministry}</td>
                  <td className="py-2.5 text-right font-mono text-xs">
                    {party ? (
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: partyColor(party.slug) }} />
                        {party.acronym}
                      </span>
                    ) : row.member.independent ? (
                      <span>Independente</span>
                    ) : (
                      <span className="text-muted">
                        —<span className="sr-only">não publicado</span>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Their party, said as the source has it: elected for it, or a member of it. Unknown parties aren't shown. */
export function PartyTag({ party, member }: { party: Party; member: Pick<GovernmentMember, "gender" | "partySource"> }) {
  const elected = member.gender === "F" ? "Eleita deputada" : "Eleito deputado";
  return (
    <span className="mt-1 flex items-center gap-1.5 font-mono text-[11px] font-normal text-muted">
      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: partyColor(party.slug) }} />
      {member.partySource === "deputy" ? `${elected} pelo ${party.acronym}` : `Militante do ${party.acronym}`}
    </span>
  );
}
