"use client";

import { isServer, useQueries } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type Ref } from "react";
import { addRecent, browserStorage, clearRecent, readRecent, removeRecent } from "@/lib/recentSearches";
import { MORE_LIMIT, referenceOf, SEARCH_SECTIONS, searchQuery, withoutExact, type SearchHit } from "@/lib/searchSections";

type Group = { key: string; label: string; hits: SearchHit[]; more: string | null };
type Answer = { state: "too_short" } | { state: "error" } | { state: "done"; groups: Group[] };

/** How long the words must rest before searching: fewer requests while typing, results still within a moment. */
const DEBOUNCE_MS = 200;

/** Results a section shows at first; «Mostrar mais» shows up to MORE_LIMIT of that section, in place. */
const FIRST = 3;

/** A line of the list: a result, or what a section's last line does (show more of it, open its whole list). */
type Line = { title: string; meta: string | null; group: string; act: { href: string } | { more: string } };

function useDebounced(value: string, ms: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

async function askSection(q: string, section: string, limit?: number): Promise<Answer> {
  const response = await fetch(`/api/procurar?q=${encodeURIComponent(q)}&seccao=${section}${limit ? `&limite=${limit}` : ""}`);
  if (!response.ok) throw new Error(`search ${response.status}`);
  return (await response.json()) as Answer;
}

/**
 * The site's search, from the header on every page (⌘K, Ctrl+K or "/" too). Each section is asked on its own
 * (GET /api/procurar), so the first results show as soon as they come; sections keep their fixed order (never by
 * party), an exact number goes first and is chosen already. A native modal dialog gives the focus trap and Esc.
 * Each section shows 3; «Mostrar mais» asks that section for up to 20 and shows them there, and the section's title
 * (and, once open, its last line) opens its whole list, when it has one.
 */
export function SearchPalette({ ref }: { ref: Ref<HTMLDialogElement> }) {
  const router = useRouter();
  const ids = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  // What the reader chose with the arrows, for these words; -1: nothing chosen, so Enter opens every result (/procurar).
  const [choice, setChoice] = useState<{ q: string | null; index: number }>({ q: null, index: -1 });
  const q = searchQuery(useDebounced(text, DEBOUNCE_MS));
  const typed = searchQuery(text);

  // Only the sections that can answer: an exact number only when the words look like one.
  const sections = useMemo(() => SEARCH_SECTIONS.filter((section) => section.key !== "exato" || (q && referenceOf(q))), [q]);
  // The sections opened with «Mostrar mais», for these words.
  const [opened, setOpened] = useState<{ q: string | null; keys: string[] }>({ q: null, keys: [] });
  const openKeys = opened.q === q ? opened.keys : [];
  const ask = (key: string, limit?: number) => ({
    queryKey: ["procurar", q, key, ...(limit ? [limit] : [])],
    queryFn: () => askSection(q!, key, limit),
    enabled: q !== null,
    staleTime: 5 * 60_000,
    // Only in the browser: on the server this timer would keep every page's render alive for 10 minutes, which ran the
    // server out of memory under crawlers (tests/serverMemory.test.ts). Infinity schedules no timer there.
    gcTime: isServer ? Infinity : 10 * 60_000,
    retry: false,
  });
  const answers = useQueries({ queries: sections.map((section) => ask(section.key)) });
  const moreAnswers = useQueries({ queries: openKeys.map((key) => ask(key, MORE_LIMIT)) });
  const moreOf = new Map(
    openKeys.map((key, index) => {
      const data = moreAnswers[index]?.data;
      return [key, data?.state === "done" ? (data.groups[0]?.hits ?? null) : null] as const;
    }),
  );

  const groups = withoutExact(
    answers.flatMap((answer) =>
      answer.data?.state === "done"
        ? answer.data.groups
            .filter((group) => group.hits.length > 0)
            .map((group) => ({ ...group, hits: moreOf.get(group.key) ?? group.hits }))
        : [],
    ),
  );
  const pending = q !== null && answers.some((answer) => answer.isPending);
  const failed = q !== null && answers.length > 0 && answers.every((answer) => answer.isError || answer.data?.state === "error");
  const everything = q ? `/procurar?q=${encodeURIComponent(q)}` : null;
  // Where a section's whole list is: its own page, or /procurar's, which loads more people in place.
  const fullList = (group: Group) => group.more ?? (group.key === "pessoas" && everything ? `${everything}#resultados-pessoas` : null);
  const sectionLines = groups.map((group): Line[] => {
    const open = openKeys.includes(group.key);
    const hits = open ? group.hits : group.hits.slice(0, FIRST);
    const list = fullList(group);
    const last: Line[] =
      !open && group.hits.length > FIRST
        ? [{ title: "Mostrar mais", meta: null, group: group.key, act: { more: group.key } }]
        : open && list
          ? [{ title: `Ver todos em ${group.label}`, meta: null, group: group.key, act: { href: list } }]
          : [];
    return [...hits.map((hit): Line => ({ title: hit.title, meta: hit.meta, group: group.key, act: { href: hit.href } })), ...last];
  });
  const options: Line[] = [
    ...sectionLines.flat(),
    ...(everything ? [{ title: "Ver todos os resultados", meta: null, group: "todos", act: { href: everything } }] : []),
  ];
  const exactOnly = groups[0]?.key === "exato" && groups[0].hits.length === 1;

  // New words: nothing chosen, unless a single exact number came back, which is chosen for Enter.
  const active = choice.q === q ? choice.index : exactOnly ? 0 : -1;
  // Where each section's options start in the list, for their ids.
  const starts = sectionLines.map((_, index) => sectionLines.slice(0, index).reduce((sum, lines) => sum + lines.length, 0));

  const optionId = (index: number) => `${ids}-opcao-${index}`;

  function close() {
    input.current?.closest("dialog")?.close();
  }

  function choose(line: Line) {
    if ("href" in line.act) return go(line.act.href);
    // Shows more of that section, where it is: the search stays open, the same line chosen (now the 4th result).
    setOpened({ q, keys: [...openKeys, line.act.more] });
    input.current?.focus();
  }

  function go(href: string) {
    addRecent(browserStorage(), text);
    close();
    setText("");
    if (/^https?:\/\//.test(href)) window.location.assign(href);
    else router.push(href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (options.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setChoice({ q, index: (active + step + options.length) % options.length });
    } else if (event.key === "Enter") {
      event.preventDefault();
      // Typed faster than the results follow (they wait DEBOUNCE_MS): the words as typed now, never the older ones.
      const typed = searchQuery(text);
      if (typed !== q) {
        if (typed) go(`/procurar?q=${encodeURIComponent(typed)}`);
        return;
      }
      const chosen = options[active];
      if (chosen) choose(chosen);
      else if (everything) go(everything);
    }
  }

  const resultsLabel = `${ids}-resultados`;
  return (
    <dialog
      ref={ref}
      aria-label="Procurar no Politicando"
      onClick={(event) => {
        // A click on the dialog element itself is a click on the backdrop.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-paper text-ink shadow-xl sm:mx-auto sm:mt-[10vh] sm:h-auto sm:max-h-[75vh] sm:max-w-xl sm:rounded-2xl sm:border sm:border-line"
    >
      <div className="flex h-full flex-col sm:max-h-[75vh]">
        {/* The box's focus shows as the line under it turning dark: the outline would sit on the dialog's edge. */}
        <div className="flex items-center gap-2 border-b-2 border-line px-4 focus-within:border-ink">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-current stroke-2 text-muted">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-label="Procurar no Politicando"
            aria-expanded={options.length > 0}
            aria-controls={resultsLabel}
            aria-autocomplete="list"
            aria-activedescendant={options[active] ? optionId(active) : undefined}
            value={text}
            onChange={(event) => setText(event.target.value)}
            // Opening the palette focuses the box: the recent searches are read then, as another tab may have changed them.
            onFocus={(event) => {
              setRecent(readRecent(browserStorage()));
              event.currentTarget.select();
            }}
            onKeyDown={onKeyDown}
            placeholder="Pessoas, partidos, propostas, notícias…"
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            // The site's :focus-visible outline isn't in a layer, so only an inline style turns it off here; the line below shows focus.
            style={{ outline: "none" }}
            className="h-14 min-w-0 flex-1 bg-transparent text-base placeholder:text-muted"
          />
          <form method="dialog">
            <button type="submit" className="rounded px-2 py-1 font-mono text-xs text-muted hover:bg-surface">
              Fechar
            </button>
          </form>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {!text.trim() && recent.length > 0 && (
            <section aria-labelledby={`${ids}-recentes`} className="mb-2">
              <div className="flex items-baseline justify-between px-2 pb-1 pt-1">
                <h2 id={`${ids}-recentes`} className="font-mono text-xs font-bold uppercase tracking-widest text-muted">
                  Pesquisas recentes
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    clearRecent(browserStorage());
                    setRecent([]);
                    input.current?.focus();
                  }}
                  className="rounded px-1 font-mono text-xs underline hover:bg-surface"
                >
                  Limpar
                </button>
              </div>
              <ul className="flex flex-col">
                {recent.map((item) => (
                  <li key={item} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setText(item);
                        input.current?.focus();
                      }}
                      className="min-w-0 flex-1 truncate rounded px-2 py-2 text-left text-sm hover:bg-surface"
                    >
                      {item}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remover «${item}»`}
                      onClick={() => {
                        removeRecent(browserStorage(), item);
                        setRecent(readRecent(browserStorage()));
                        input.current?.focus();
                      }}
                      className="flex size-8 shrink-0 items-center justify-center rounded text-muted hover:bg-surface"
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 fill-none stroke-current stroke-2">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!text.trim() && (
            <p className="px-2 py-2 text-sm text-muted">
              Pessoas, partidos, propostas ao Orçamento, iniciativas, votações, notícias, o blog, a agenda, contratos e mais. Também um
              número, como «1843C».
            </p>
          )}

          <p role="status" className="px-2 text-sm text-muted empty:hidden">
            {text.trim() && !typed
              ? "Escreve pelo menos 2 letras."
              : failed
                ? "Não foi possível procurar agora. Tenta daqui a pouco."
                : q && !pending && groups.length === 0
                  ? `Nada encontrado para «${q}».`
                  : pending && groups.length === 0
                    ? "A procurar…"
                    : ""}
          </p>

          <div role="listbox" id={resultsLabel} aria-label="Resultados" hidden={options.length === 0}>
            {groups.map((group, groupIndex) => {
              const start = starts[groupIndex]!;
              const headingId = `${ids}-grupo-${group.key}`;
              const list = fullList(group);
              const loading = openKeys.includes(group.key) && !moreOf.get(group.key) && moreAnswers[openKeys.indexOf(group.key)]?.isPending;
              return (
                <div key={group.key} role="group" aria-labelledby={headingId} className="mb-2">
                  <div id={headingId} className="px-2 pb-1 pt-2 font-mono text-xs font-bold uppercase tracking-widest text-muted">
                    {list ? (
                      <>
                        {/* A list box holds only options: the title is a shortcut for the mouse, and the keyboard has
                            the same place in the section's last line («Mostrar mais», then «Ver todos em …»). */}
                        <span className="sr-only">{group.label}</span>
                        <a
                          href={list}
                          aria-hidden="true"
                          tabIndex={-1}
                          onClick={(event) => {
                            event.preventDefault();
                            go(list);
                          }}
                          className="rounded hover:text-ink hover:underline"
                        >
                          {group.label} →
                        </a>
                      </>
                    ) : (
                      group.label
                    )}
                  </div>
                  {sectionLines[groupIndex]!.map((line, index) => (
                    <Option
                      key={`${"href" in line.act ? line.act.href : "mais"}|${line.title}|${line.meta ?? ""}`}
                      id={optionId(start + index)}
                      selected={active === start + index}
                      title={line.title}
                      meta={line.meta}
                      action={!("href" in line.act) || line.act.href === list}
                      onChoose={() => choose(line)}
                    />
                  ))}
                  {loading && <p className="px-2 py-1 font-mono text-xs text-muted">A carregar…</p>}
                </div>
              );
            })}
            {everything && (
              <div className="border-t border-line pt-1">
                <Option
                  id={optionId(options.length - 1)}
                  selected={active === options.length - 1}
                  title="Ver todos os resultados"
                  meta={null}
                  onChoose={() => go(everything)}
                />
              </div>
            )}
          </div>
        </div>

        <p aria-hidden="true" className="hidden border-t border-line px-4 py-2 font-mono text-[11px] text-muted sm:block">
          ↑↓ para escolher · Enter para abrir · Esc para fechar
        </p>
      </div>
    </dialog>
  );
}

function Option({
  id,
  selected,
  title,
  meta,
  action = false,
  onChoose,
}: {
  id: string;
  selected: boolean;
  title: string;
  meta: string | null;
  /** A section's last line (show more, open its whole list): smaller, like a link. */
  action?: boolean;
  onChoose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The chosen one stays in view as the arrows move through a long list.
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <div
      ref={ref}
      id={id}
      role="option"
      aria-selected={selected}
      onClick={onChoose}
      className={`cursor-pointer rounded px-2 py-2 hover:bg-surface ${selected ? "bg-surface outline outline-2 -outline-offset-2 outline-ink" : ""}`}
    >
      {action ? (
        <span className="block font-mono text-xs font-bold underline">
          {title}
          <span aria-hidden="true"> {title === "Mostrar mais" ? "↓" : "→"}</span>
        </span>
      ) : (
        <span className="block text-sm font-bold leading-snug">{title}</span>
      )}
      {meta && <span className="block font-mono text-xs text-muted">{meta}</span>}
    </div>
  );
}
