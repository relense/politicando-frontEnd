// @vitest-environment node
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { request } from "@/lib/api/client";
import { forwardToApi } from "@/lib/api/proxy";

// The API's private address on Render: the site's server calls it there, so the answers aren't billed as bandwidth.
const INTERNAL = "http://politicando-api.internal:10000/api/v2";
const PUBLIC = "http://api.test/api/v2";

const asked: string[] = [];
const server = setupServer(
  http.all("*", ({ request }) => {
    asked.push(request.url);
    return HttpResponse.json({ ok: true });
  }),
);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  asked.length = 0;
  vi.unstubAllEnvs();
});
afterAll(() => server.close());

describe("the site's server calls the API", () => {
  it("at its private address when INTERNAL_API_URL is set", async () => {
    vi.stubEnv("INTERNAL_API_URL", INTERNAL);
    await request("/parties", z.unknown(), { next: { revalidate: 60 } });
    await request("/initiatives/1", z.unknown(), { cache: "no-store" });
    expect(asked).toEqual([`${INTERNAL}/parties`, `${INTERNAL}/initiatives/1`]);
  });

  it("at its public address without it", async () => {
    await request("/parties", z.unknown(), { cache: "no-store" });
    expect(asked).toEqual([`${PUBLIC}/parties`]);
  });

  it("forwards the reader's account calls to the private address too", async () => {
    vi.stubEnv("INTERNAL_API_URL", INTERNAL);
    await forwardToApi(new NextRequest("http://site.test/api/v2/me?x=1"), ["me"]);
    expect(asked).toEqual([`${INTERNAL}/me?x=1`]);
  });
});

describe("while next build prerenders the plain pages", () => {
  it("calls the API at its public address: Render's private network isn't there during builds", async () => {
    vi.stubEnv("INTERNAL_API_URL", INTERNAL);
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await request("/parties", z.unknown(), { cache: "no-store" });
    expect(asked).toEqual([`${PUBLIC}/parties`]);
  });

  it("keeps a page calm with the API down, so a deploy never waits on the API; live, only «none here» is kept", async () => {
    const { ApiError, keepsCalm } = await import("@/lib/api/client");
    const down = new ApiError("Network error", null);
    const failing = new ApiError("Failing", 503);
    expect(keepsCalm(new ApiError("Not found", 404))).toBe(true);
    expect(keepsCalm(new ApiError("Refused", 400))).toBe(true);
    expect(keepsCalm(down)).toBe(false);
    expect(keepsCalm(failing)).toBe(false);
    expect(keepsCalm(new Error("a bug"))).toBe(false);
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    expect(keepsCalm(down)).toBe(true);
    expect(keepsCalm(failing)).toBe(true);
    expect(keepsCalm(new Error("a bug"))).toBe(false);
  });

  it("calmly(fallback): the outage (no answer, 5xx) thrown on, so the page answers 500; anything else the fallback", async () => {
    const { ApiError, calmly } = await import("@/lib/api/client");
    const down = new ApiError("Network error", null);
    expect(() => calmly([])(down)).toThrow(down);
    expect(() => calmly([])(new ApiError("Failing", 503))).toThrow("Failing");
    expect(calmly([])(new ApiError("Not found", 404))).toEqual([]);
    expect(calmly(null)(new ApiError("Refused", 400))).toBeNull();
    // An answer that doesn't match its schema isn't an outage: the section is left out, the page stands (tolerant schemas).
    expect(calmly(null)(new ApiError("Unexpected response from /parties", 200))).toBeNull();
    expect(calmly(null)(new Error("a bug in a mapper"))).toBeNull();
    expect(await Promise.reject(new ApiError("Not found", 404)).catch(calmly("calm"))).toBe("calm");
    // While building, nothing waits on the API.
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    expect(calmly("calm")(down)).toBe("calm");
  });
});
