import { afterEach, describe, expect, it, vi } from "vitest";
import { outletClick, track, trackWhenReady, umamiEvent } from "@/lib/analytics";

type WithUmami = { umami?: { track: (name: string, data?: Record<string, unknown>) => void } };

afterEach(() => {
  delete (window as WithUmami).umami;
});

describe("track: an event that happened (after the API said yes)", () => {
  it("goes to Umami with its details", () => {
    const spy = vi.fn();
    (window as WithUmami).umami = { track: spy };
    track("comment-sent", { where: "story", story: 472 });
    expect(spy).toHaveBeenCalledWith("comment-sent", { where: "story", story: 472 });
  });
  it("does nothing without Umami (not set up, blocked, Do Not Track) and never throws", () => {
    expect(() => track("register")).not.toThrow();
    (window as WithUmami).umami = {
      track: () => {
        throw new Error("blocked");
      },
    };
    expect(() => track("register")).not.toThrow();
  });
  it("leaves out empty details", () => {
    const spy = vi.fn();
    (window as WithUmami).umami = { track: spy };
    track("search", { where: "news", filter: undefined, party: null });
    expect(spy).toHaveBeenCalledWith("search", { where: "news" });
    track("login");
    expect(spy).toHaveBeenLastCalledWith("login", undefined);
  });
});

describe("umamiEvent: the attributes Umami counts a press by", () => {
  it("names the event and each detail", () => {
    expect(umamiEvent("outlet-click", { domain: "publico.pt", position: 2 })).toEqual({
      "data-umami-event": "outlet-click",
      "data-umami-event-domain": "publico.pt",
      "data-umami-event-position": "2",
    });
  });
  it("leaves out empty details", () => {
    expect(umamiEvent("podcast-play", { episode: null })).toEqual({ "data-umami-event": "podcast-play" });
  });
});

describe("outletClick: a link out to a news outlet", () => {
  it("names the outlet's domain and where on the site it was", () => {
    expect(outletClick("https://www.publico.pt/2026/11/19/politica/x", "card")).toEqual({
      "data-umami-event": "outlet-click",
      "data-umami-event-domain": "publico.pt",
      "data-umami-event-where": "card",
    });
  });
  it("is a plain event for a broken address", () => {
    expect(outletClick("not a url", "page")).toEqual({ "data-umami-event": "outlet-click", "data-umami-event-where": "page" });
  });
});

describe("trackWhenReady: an event as a page opens, before Umami's deferred script may have loaded", () => {
  it("waits for Umami, then sends once", () => {
    vi.useFakeTimers();
    try {
      const spy = vi.fn();
      trackWhenReady("signup-view", { from: "/noticias/1" });
      vi.advanceTimersByTime(500);
      (window as WithUmami).umami = { track: spy };
      vi.advanceTimersByTime(5000);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith("signup-view", { from: "/noticias/1" });
    } finally {
      vi.useRealTimers();
    }
  });
  it("gives up quietly when Umami never comes (blocked, not set up)", () => {
    vi.useFakeTimers();
    try {
      expect(() => {
        trackWhenReady("signup-view");
        vi.advanceTimersByTime(60_000);
      }).not.toThrow();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
