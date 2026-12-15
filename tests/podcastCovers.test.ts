import { describe, expect, it } from "vitest";
import { isAllowedCover, isCdnImage } from "../lib/podcastCovers";

describe("podcast covers", () => {
  it("accepts Spotify's covers and our CDN's copies", () => {
    expect(isAllowedCover("https://i.scdn.co/image/abc")).toBe(true);
    expect(isAllowedCover("https://cdn.politicando.pt/img/0f3a.webp")).toBe(true);
  });

  it("accepts the show's and episodes' covers on our CDN, which go through the optimiser (3000×3000 JPEGs)", () => {
    expect(isAllowedCover("https://cdn.politicando.pt/podcast/cover-1d6736764d348585.jpg")).toBe(true);
    expect(isCdnImage("https://cdn.politicando.pt/podcast/cover-1d6736764d348585.jpg")).toBe(false);
    expect(isAllowedCover("https://cdn.politicando.pt/podcast/episodes/x.mp3")).toBe(false);
  });

  it("refuses other hosts, other CDN folders and plain http", () => {
    expect(isAllowedCover("https://example.com/cover.jpg")).toBe(false);
    expect(isAllowedCover("https://cdn.politicando.pt/tmp/videos/x.mp4")).toBe(false);
    expect(isAllowedCover("http://cdn.politicando.pt/img/0f3a.webp")).toBe(false);
    expect(isAllowedCover(null)).toBe(false);
    expect(isAllowedCover("not a url")).toBe(false);
  });

  it("tells our CDN's photos apart, which need no optimiser", () => {
    expect(isCdnImage("https://cdn.politicando.pt/img/0f3a.webp")).toBe(true);
    expect(isCdnImage("https://i.scdn.co/image/abc")).toBe(false);
  });
});
