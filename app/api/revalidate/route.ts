import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { purgeCloudflare } from "@/lib/cloudflare";
import { answerRevalidate } from "@/lib/revalidate";

/**
 * The backend, after each job (backend docs, frontend contract in lib/revalidate.ts). `expire: 0`: the old copy is never
 * served again, so the next reader gets fresh data, not the stale copy while a new one builds. Cloudflare's copies of the
 * pages showing that data are cleared once the answer is sent (lib/cloudflare.ts; nothing without its env vars).
 */
export async function POST(request: Request): Promise<Response> {
  return answerRevalidate(request, {
    secret: process.env.REVALIDATE_SECRET,
    drop: (tag) => revalidateTag(tag, { expire: 0 }),
    clearEdge: (tags) => after(() => purgeCloudflare({ tags })),
  });
}
