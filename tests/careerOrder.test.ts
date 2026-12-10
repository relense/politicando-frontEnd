import { describe, expect, it } from "vitest";
import { newestFirst } from "@/lib/records";

const step = (title: string, from: string | null, current = false) => ({ title, from, current });

describe("a career, newest first", () => {
  it("ongoing first, then by start date latest first, undated last", () => {
    const steps = [
      step("A", "2005-01-01"),
      step("B", null),
      step("C", "2019-03-01"),
      step("D", "2011-06-01", true),
      step("E", "2015-01-01"),
    ];
    expect(newestFirst(steps).map((each) => each.title)).toEqual(["D", "C", "E", "A", "B"]);
  });
});
