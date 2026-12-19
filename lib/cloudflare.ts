/**
 * Clears Cloudflare's copies of the site's pages: by tag after the backend's ping (the tags pages carry, lib/edgeCache.ts),
 * and everything after a deploy (instrumentation.ts), so no kept page points at the old version's scripts. Needs
 * CLOUDFLARE_ZONE_ID and CLOUDFLARE_API_TOKEN (a token with Zone · Cache Purge · Purge on the site's zone only), set on the
 * production service only; without them it does nothing. Never throws: a failed clear is logged, and the page simply
 * expires on its own.
 */
type Target = { tags: string[] } | { everything: true };
type Options = { env?: Record<string, string | undefined>; fetcher?: typeof fetch };

const TIMEOUT = 5000;

export async function purgeCloudflare(target: Target, { env = process.env, fetcher = fetch }: Options = {}): Promise<boolean> {
  const zone = env.CLOUDFLARE_ZONE_ID;
  const token = env.CLOUDFLARE_API_TOKEN;
  if (!zone || !token) return false;
  if ("tags" in target && target.tags.length === 0) return false;
  const body = "tags" in target ? { tags: target.tags } : { purge_everything: true };
  try {
    const response = await fetcher(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zone)}/purge_cache`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (response.ok) return true;
    const answer = await response.text().catch(() => "");
    console.error(`Cloudflare purge refused (${response.status}): ${answer.slice(0, 300)}`);
  } catch (error) {
    console.error(`Cloudflare purge failed: ${String(error)}`);
  }
  return false;
}

/** How long after the server starts: Render sends every visit to a new version once its health check passes. */
const DEPLOY_SETTLE_MS = 120_000;

/**
 * After a deploy (instrumentation.ts, once per server start), everything Cloudflare keeps is cleared: a page kept from
 * the old version names its scripts, which the new one no longer serves. Waits until Render has moved the visits to the
 * new version, or Cloudflare would refill from the old one. A restart clears too, which only costs a refill.
 */
export function clearAfterDeploy({
  env = process.env,
  purge = purgeCloudflare,
}: { env?: Record<string, string | undefined>; purge?: (target: Target) => Promise<boolean> } = {}) {
  if (env.NEXT_PHASE === "phase-production-build" || !env.CLOUDFLARE_ZONE_ID || !env.CLOUDFLARE_API_TOKEN) return;
  const timer = setTimeout(() => void purge({ everything: true }), DEPLOY_SETTLE_MS);
  // Never keeps the process alive on its own.
  timer.unref?.();
}
