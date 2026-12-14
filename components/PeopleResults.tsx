"use client";

import Link from "next/link";
import { useState } from "react";
import { searchLocalOfficialsPage } from "@/lib/api/localOfficials";
import { formatNumber } from "@/lib/format";
import { localHit, mergePeople, type PeopleStart, type RankedHit } from "@/lib/peopleSearch";

const FIRST = 5;
const STEP = 10;
/** Local names asked for at a time in the browser (the API allows up to 50). */
const PAGE = 20;

/** One result: the name and what they are. Shared with the page's other sections. */
export function HitItem({ title, meta, href }: { title: string; meta: string | null; href: string }) {
  return (
    <li className="border-b border-line">
      <Link href={href} className="group block py-2">
        <span className="block font-serif text-lg font-bold leading-snug [overflow-wrap:anywhere] group-hover:underline">{title}</span>
        {meta && <span className="block font-mono text-[11px] text-muted [overflow-wrap:anywhere]">{meta}</span>}
      </Link>
    </li>
  );
}

/**
 * The search page's people: 5 first, best name first whatever the kind, then «Ver mais pessoas» shows 10 more, asking
 * the API for the next page of local names only when the ones loaded run out. Nobody who matches looks missing.
 */
export function PeopleResults({ start }: { start: PeopleStart }) {
  const [locals, setLocals] = useState<RankedHit[]>(start.locals);
  const [cursor, setCursor] = useState(start.nextCursor);
  const [shown, setShown] = useState(FIRST);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const total = start.deputies.length + start.localTotal;
  const merged = mergePeople(start.deputies, locals, cursor === null);
  const visible = merged.slice(0, shown);
  const canMore = visible.length < total && (merged.length > visible.length || cursor !== null);

  async function more() {
    const want = visible.length + STEP;
    let list = locals;
    let next = cursor;
    setLoading(true);
    setFailed(false);
    try {
      while (next && mergePeople(start.deputies, list, false).length < want) {
        const page = await searchLocalOfficialsPage(start.q, { limit: PAGE, cursor: next });
        list = [...list, ...page.items.map((item) => localHit(item, start.q, start.acronyms))];
        next = page.items.length > 0 ? page.nextCursor : null;
      }
      setLocals(list);
      setCursor(next);
      setShown(want);
    } catch {
      // What was loaded stays, the rest can be asked for again.
      setLocals(list);
      setShown(Math.max(shown, mergePeople(start.deputies, list, false).length));
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <ul className="mt-1 flex flex-col">
        {visible.map((hit) => (
          <HitItem key={`${hit.title}|${hit.href}|${hit.meta ?? ""}`} title={hit.title} meta={hit.meta} href={hit.href} />
        ))}
      </ul>
      {/* Said after each load, for screen readers; only once more than the first few are shown. */}
      <p role="status" className="sr-only">
        {shown > FIRST ? `A mostrar ${formatNumber(visible.length)} de ${formatNumber(total)} pessoas.` : ""}
      </p>
      {failed && (
        <p role="alert" className="mt-2 text-sm text-danger">
          Não foi possível carregar mais pessoas. Tenta outra vez.
        </p>
      )}
      {canMore && (
        <button
          type="button"
          onClick={more}
          disabled={loading}
          className="mt-3 rounded-full border border-line px-4 py-2 font-mono text-xs font-bold hover:bg-surface disabled:opacity-60"
        >
          {loading ? "A carregar…" : `Ver mais pessoas (${formatNumber(total)})`}
        </button>
      )}
    </>
  );
}
