import { z } from "zod";
import { ApiError, cached, request, searchOf } from "./client";

/**
 * Plenary votes, one item per vote, newest first (backend docs/parliament-api.md, "GET /votes"). Only what search shows
 * is read: when, which phase, the result and the initiative it was about. Each item is read on its own, so one the page
 * can't read is left out.
 */
export type VoteHit = {
  id: string;
  date: string | null;
  phase: string | null;
  result: string | null;
  initiative: { id: number; type: string; number: string | null; title: string };
};

const itemSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  date: z.string().nullish().catch(null),
  phase: z.string().nullish().catch(null),
  result: z.string().nullish().catch(null),
  initiative: z.object({ id: z.number(), type: z.string(), number: z.string().nullish().catch(null), title: z.string() }),
});
const pageSchema = z.object({ items: z.array(z.unknown()).catch([]) });

/** Votes about the words (in the initiative's title) or the number ("377", "377/XVII"); null from an API without it. */
export async function searchVotes(q: string, limit = 5): Promise<VoteHit[] | null> {
  try {
    const page = await request(`/votes${searchOf({ q, limit })}`, pageSchema, cached);
    return page.items.flatMap((item) => {
      const parsed = itemSchema.safeParse(item);
      if (!parsed.success) return [];
      const { id, date, phase, result, initiative } = parsed.data;
      return [
        {
          id,
          date: date ?? null,
          phase: phase ?? null,
          result: result ?? null,
          initiative: { ...initiative, number: initiative.number ?? null },
        },
      ];
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
