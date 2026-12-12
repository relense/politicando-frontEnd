import { describe, expect, it } from "vitest";
import { hideArticle, undoable } from "@/components/ArticleMenu";
import { readerPrefs, updateReaderPrefs } from "@/lib/readerPrefs";

describe("undoing a hidden news card", () => {
  it("brings back only that card: what the reader did since is kept", () => {
    hideArticle(1);
    hideArticle(2);
    updateReaderPrefs((prefs) => ({ ...prefs, saved: [...prefs.saved, 3] }));
    undoable.get(1)!.undo();
    expect(readerPrefs().hidden).toEqual([2]);
    expect(readerPrefs().saved).toEqual([3]);
    expect(undoable.has(1)).toBe(false);
  });
});
