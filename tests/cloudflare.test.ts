import { describe, expect, it, vi } from "vitest";
import { clearAfterDeploy, purgeCloudflare } from "@/lib/cloudflare";

const env = { CLOUDFLARE_ZONE_ID: "zone123", CLOUDFLARE_API_TOKEN: "token456" };
const ok = () => vi.fn(async () => Response.json({ success: true }));

describe("clearing Cloudflare's copies (POST /zones/:zone/purge_cache)", () => {
  it("does nothing while the zone or the token isn't set, e.g. on the testing deployment or in local runs", async () => {
    const fetcher = ok();
    expect(await purgeCloudflare({ tags: ["parliament"] }, { env: {}, fetcher })).toBe(false);
    expect(await purgeCloudflare({ tags: ["parliament"] }, { env: { CLOUDFLARE_ZONE_ID: "zone123" }, fetcher })).toBe(false);
    expect(await purgeCloudflare({ everything: true }, { env: { CLOUDFLARE_API_TOKEN: "token456" }, fetcher })).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("clears the pages carrying the given tags", async () => {
    const fetcher = ok();
    expect(await purgeCloudflare({ tags: ["parliament", "government"] }, { env, fetcher })).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.cloudflare.com/client/v4/zones/zone123/purge_cache");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer token456");
    expect(JSON.parse(String(init.body))).toEqual({ tags: ["parliament", "government"] });
  });

  it("clears everything (after a deploy)", async () => {
    const fetcher = ok();
    expect(await purgeCloudflare({ everything: true }, { env, fetcher })).toBe(true);
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ purge_everything: true });
  });

  it("asks nothing for no tags", async () => {
    const fetcher = ok();
    expect(await purgeCloudflare({ tags: [] }, { env, fetcher })).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("never throws: a refusal or a network failure is logged and answered false, so the ping still succeeds", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const refused = vi.fn(async () => Response.json({ success: false, errors: [{ message: "Authentication error" }] }, { status: 403 }));
    expect(await purgeCloudflare({ tags: ["budget"] }, { env, fetcher: refused })).toBe(false);
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await purgeCloudflare({ tags: ["budget"] }, { env, fetcher: down })).toBe(false);
    expect(log).toHaveBeenCalledTimes(2);
    // The token is never written to the log.
    expect(JSON.stringify(log.mock.calls)).not.toContain("token456");
    log.mockRestore();
  });
});

describe("clearing Cloudflare after a deploy", () => {
  it("clears everything once, two minutes after the server starts: by then Render sends every visit to the new version", async () => {
    vi.useFakeTimers();
    const purge = vi.fn(async () => true);
    clearAfterDeploy({ env, purge });
    await vi.advanceTimersByTimeAsync(119_000);
    expect(purge).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(purge.mock.calls).toEqual([[{ everything: true }]]);
    vi.useRealTimers();
  });

  it("does nothing while building, or without the zone and token", async () => {
    vi.useFakeTimers();
    const purge = vi.fn(async () => true);
    clearAfterDeploy({ env: { ...env, NEXT_PHASE: "phase-production-build" }, purge });
    clearAfterDeploy({ env: {}, purge });
    await vi.advanceTimersByTimeAsync(300_000);
    expect(purge).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
