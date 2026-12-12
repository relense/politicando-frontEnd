import { describe, expect, it } from "vitest";
import { decodeEntities as inBrowser } from "@/lib/decodeEntities.browser";
import { decodeEntities as onServer } from "@/lib/decodeEntities";

describe("outlets' HTML entities, decoded the same in the browser and on the server", () => {
  const samples = [
    "Governo &quot;aprova&quot; o OE &#8211; 2027",
    "A&amp;B &aacute; &ccedil;&atilde;o",
    "sem entidades",
    "&#x1F1F5;&#x1F1F9;",
  ];

  it("gives the same text either way", () => {
    for (const sample of samples) expect(inBrowser(sample)).toBe(onServer(sample));
  });

  it("never creates an element from the text", () => {
    (window as unknown as { __decoded?: number }).__decoded = undefined;
    const text = inBrowser('&lt;b&gt;x&lt;/b&gt; <img src=x onerror="window.__decoded=1">');
    expect(text).toBe('<b>x</b> <img src=x onerror="window.__decoded=1">');
    expect((window as unknown as { __decoded?: number }).__decoded).toBeUndefined();
  });
});
