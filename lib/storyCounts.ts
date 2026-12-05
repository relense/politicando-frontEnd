"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getStoryCounts, type StoryCounts } from "@/lib/api/stories";

/*
 * Pages with stories may be cached copies a minute or more old (Cloudflare and Next), and Importa and comment numbers
 * change all the time. Once a page has loaded, every story on it is asked for in one go (GET /stories/counts) and the
 * numbers update in place. Once per page: never on a timer. The reader's own mark comes from the account (/me/state),
 * and a mark made on this visit wins over these numbers (components/ImportaButton.tsx).
 */

const counts = new Map<number, StoryCounts>();
const EVENT = "story-counts";

/** Ids waiting for the next request, and those already asked for on this page. */
let waiting = new Set<number>();
let asked = new Set<number>();
let page: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  timer = null;
  const ids = [...waiting];
  waiting = new Set();
  if (ids.length === 0) return;
  void getStoryCounts(ids).then((answer) => {
    if (answer.size === 0) return;
    for (const [id, value] of answer) counts.set(id, value);
    window.dispatchEvent(new Event(EVENT));
  });
}

/** A story shown on this page: asked for once, together with the others shown at the same time. */
function watch(id: number) {
  // Another page (a client-side navigation): its stories are asked for again.
  const here = window.location.pathname + window.location.search;
  if (here !== page) {
    page = here;
    asked = new Set();
  }
  if (asked.has(id)) return;
  asked.add(id);
  waiting.add(id);
  // After every card of the page has mounted, so they all go in one request.
  timer ??= setTimeout(flush, 0);
}

const subscribe = (callback: () => void) => {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
};

/** The live numbers of a story on this page, or null until (and unless) they arrive. */
export function useStoryCounts(id: number): StoryCounts | null {
  useEffect(() => watch(id), [id]);
  return useSyncExternalStore(
    subscribe,
    () => counts.get(id) ?? null,
    () => null,
  );
}

/** For tests: forget every number and request. */
export function forgetStoryCounts() {
  counts.clear();
  waiting = new Set();
  asked = new Set();
  page = null;
  if (timer) clearTimeout(timer);
  timer = null;
}
