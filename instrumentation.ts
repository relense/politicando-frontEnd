/** Once per server start (Next's instrumentation hook): Cloudflare's copies are cleared after a deploy (lib/cloudflare.ts). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { clearAfterDeploy } = await import("@/lib/cloudflare");
  clearAfterDeploy();
}
