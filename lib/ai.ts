import type { EditorialPost } from "@/lib/types";

/**
 * Where AI wrote what readers see, until the API says so per item (aiGenerated / humanReviewed). Today nothing is
 * reviewed by a person before it goes up: the daily article and the podcast come from the studio under this byline, and
 * the Budget summaries are flagged `automatic`.
 */
export const AI_BYLINE = "Redação Politicando";

/** What the label says of a post written by AI: its text, or (a podcast) the script and the voice. */
export function aiPost(post: Pick<EditorialPost, "kind" | "authorName">): "text" | "audio" | null {
  if ((post.authorName ?? AI_BYLINE) !== AI_BYLINE) return null;
  if (post.kind === "article") return "text";
  if (post.kind === "podcast") return "audio";
  return null;
}
