import { describe, expect, it } from "vitest";
import { archivedLink, archiveNote, archiveTitle, type LinkArchive } from "@/lib/archive";

const archive = (over: Partial<LinkArchive> = {}): LinkArchive => ({
  status: "ok",
  arquivoPt: "https://arquivo.pt/wayback/20261216100200/https://www.exemplo.pt/a",
  wayback: "https://web.archive.org/web/20261216100200/https://www.exemplo.pt/a",
  archivedAt: "2026-12-16T10:02:00Z",
  checkedAt: "2026-12-16T12:00:00Z",
  ...over,
});
const PT = "https://www.exemplo.pt/a";
const COM = "https://www.exemplo.com/a";

describe("archivedLink, fallback (the default)", () => {
  it("no URL: nothing", () => expect(archivedLink(null, archive())).toBeNull());
  it("no archive: the original, as today", () => expect(archivedLink(PT, null)).toEqual({ kind: "original", href: PT, copy: null }));
  it.each(["ok", "redirected", "unknown"] as const)("%s: the original, no copy", (status) =>
    expect(archivedLink(PT, archive({ status }))).toEqual({ kind: "original", href: PT, copy: null }),
  );
  it("broken, a .pt site: Arquivo.pt's copy", () =>
    expect(archivedLink(PT, archive({ status: "broken" }))).toEqual({
      kind: "copy",
      href: archive().arquivoPt,
      date: "2026-12-16T10:02:00Z",
    }));
  it("broken, another site: the Wayback Machine's copy", () =>
    expect(archivedLink(COM, archive({ status: "broken" }))).toMatchObject({ kind: "copy", href: archive().wayback }));
  it("broken, the preferred archive has none: the other one", () => {
    expect(archivedLink(PT, archive({ status: "broken", arquivoPt: null }))).toMatchObject({ kind: "copy", href: archive().wayback });
    expect(archivedLink(COM, archive({ status: "broken", wayback: null }))).toMatchObject({ kind: "copy", href: archive().arquivoPt });
  });
  it("broken, no copy: unavailable, never a dead link", () =>
    expect(archivedLink(PT, archive({ status: "broken", arquivoPt: null, wayback: null }))).toEqual({ kind: "unavailable" }));
});

describe("archivedLink, always", () => {
  it("the original plus its copy", () =>
    expect(archivedLink(PT, archive(), "always")).toEqual({
      kind: "original",
      href: PT,
      copy: { href: archive().arquivoPt, date: "2026-12-16T10:02:00Z" },
    }));
  it("no copy yet: the original only", () =>
    expect(archivedLink(PT, archive({ arquivoPt: null, wayback: null }), "always")).toEqual({ kind: "original", href: PT, copy: null }));
  it("broken: the copy in its place", () =>
    expect(archivedLink(COM, archive({ status: "broken" }), "always")).toMatchObject({ kind: "copy" }));
});

describe("wording", () => {
  it("the note and its title", () => {
    expect(archiveNote("2026-12-16T10:02:00Z")).toBe("arquivo · 16 dez 2026");
    expect(archiveNote(null)).toBe("arquivo");
    expect(archiveTitle("2026-12-16T10:02:00Z")).toBe(
      "O link original deixou de funcionar; esta é uma cópia guardada a 16 de dezembro de 2026",
    );
    expect(archiveTitle(null)).toBe("O link original deixou de funcionar; esta é uma cópia guardada");
  });
});
