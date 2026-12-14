"use client";

import { useEffect } from "react";
import { decodeParam } from "@/lib/format";

/**
 * Opens a page at the top. Next keeps the scroll position when the new page's first element is already on screen,
 * so a person reached from far down another page would open halfway. A link to a spot (#votacoes) still goes there,
 * placed again after the page loads.
 */
export function ScrollToTop({ id }: { id: string }) {
  useEffect(() => {
    if (window.location.hash) {
      // The spot again once the page has its script: anything that moved the page while it loaded can't hide it.
      const id = decodeParam(window.location.hash.slice(1));
      if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [id]);
  return null;
}
