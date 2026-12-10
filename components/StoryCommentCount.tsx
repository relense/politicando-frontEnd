"use client";

import { formatNumber } from "@/lib/format";
import { useStoryCounts } from "@/lib/storyCounts";

/**
 * A story's number of comments: the page's, then the live one once it arrives (lib/storyCounts.ts), since the page may be
 * a cached copy. `labelClassName` hides the word where there's no room ("sr-only", "max-sm:sr-only").
 */
export function StoryCommentCount({ id, count, labelClassName }: { id: number; count: number; labelClassName?: string }) {
  const live = useStoryCounts(id);
  const shown = live?.comments ?? count;
  // No "0 comentários": an invitation instead.
  if (shown === 0) return <span className={labelClassName}>Comentar</span>;
  return (
    <>
      <span className="tabular-nums">{formatNumber(shown)}</span>{" "}
      <span className={labelClassName}>{shown === 1 ? "comentário" : "comentários"}</span>
    </>
  );
}
