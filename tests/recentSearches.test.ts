import { describe, expect, it } from "vitest";
import { addRecent, clearRecent, readRecent, removeRecent } from "@/lib/recentSearches";

const memory = (initial?: string) => {
  const store = new Map<string, string>(initial === undefined ? [] : [["recent-searches", initial]]);
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  };
};

describe("recent searches (on the reader's device only)", () => {
  it("newest first, at most 5, the same words once whatever the case", () => {
    const storage = memory();
    for (const q of ["rendas", "IRS", "habitação", "Águeda", "PS", "saúde"]) addRecent(storage, q);
    addRecent(storage, "irs");
    expect(readRecent(storage)).toEqual(["irs", "saúde", "PS", "Águeda", "habitação"]);
  });

  it("keeps the query as searched, and nothing too short", () => {
    const storage = memory();
    addRecent(storage, "  rendas  ");
    addRecent(storage, "a");
    expect(readRecent(storage)).toEqual(["rendas"]);
  });

  it("one removed, or all cleared", () => {
    const storage = memory(JSON.stringify(["irs", "rendas"]));
    removeRecent(storage, "IRS");
    expect(readRecent(storage)).toEqual(["rendas"]);
    clearRecent(storage);
    expect(readRecent(storage)).toEqual([]);
  });

  it("whatever else is stored there reads as nothing", () => {
    expect(readRecent(memory("{not json"))).toEqual([]);
    expect(readRecent(memory(JSON.stringify({ a: 1 })))).toEqual([]);
    expect(readRecent(memory(JSON.stringify(["ok", 3, null])))).toEqual(["ok"]);
    expect(readRecent(null)).toEqual([]);
  });
});
