"use client";

import { useEffect } from "react";

/** Opens the agenda at today's latest started event, unless the link already points somewhere (`#evento-…`). */
export function OpenAtEvent({ id }: { id: string }) {
  useEffect(() => {
    if (window.location.hash) return;
    document.getElementById(`evento-${id}`)?.scrollIntoView({ block: "start" });
  }, [id]);
  return null;
}
