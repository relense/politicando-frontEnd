import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every .ts/.tsx file under the folders the server renders from. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("the server keeps no page in memory after it's sent", () => {
  // On the server, a finite gcTime starts a timer on each render's query cache, and the timer keeps that render (its
  // queries, data and response) alive until it fires: a search box with 10 minutes ran the server out of memory
  // under crawlers (14 Dec 2026), as the feed's 30 minutes had before. Infinity schedules no timer there.
  it("every query's gcTime is Infinity on the server", () => {
    const unguarded = ["app", "components", "lib"].flatMap(sources).flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/gcTime:\s*([^,\n}]+)/g)]
        .map((match) => match[1]!.trim())
        .filter((value) => value !== "Infinity" && !value.startsWith("isServer ? Infinity"))
        .map((value) => `${file}: gcTime: ${value}`),
    );
    expect(unguarded).toEqual([]);
  });
});
