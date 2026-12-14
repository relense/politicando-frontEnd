import { describe, expect, it } from "vitest";
import { parseShowNotes, type ShowNode } from "@/lib/showNotes";

/** The tree as compact HTML-ish text, to compare at a glance. */
const print = (nodes: ShowNode[]): string =>
  nodes
    .map((node) =>
      node.type === "text"
        ? node.text
        : node.tag === "br"
          ? "<br>"
          : `<${node.tag}${node.href ? ` href=${node.href}` : ""}>${print(node.children)}</${node.tag}>`,
    )
    .join("");

describe("show notes", () => {
  it("keeps the allowed tags, with links on http(s) only", () => {
    const html =
      '<p>O <strong>Orçamento</strong> e <em>a saúde</em>.<br/>Fontes:</p><ul><li><a href="https://www.parlamento.pt/x?a=1&amp;b=2">Parlamento</a></li></ul><ol><li>Um</li></ol>';
    expect(print(parseShowNotes(html))).toBe(
      "<p>O <strong>Orçamento</strong> e <em>a saúde</em>.<br>Fontes:</p><ul><li><a href=https://www.parlamento.pt/x?a=1&b=2>Parlamento</a></li></ul><ol><li>Um</li></ol>",
    );
  });

  it("drops scripts, styles and frames with their content, and other tags but not their text", () => {
    const html =
      '<p>Antes<script>alert(1)</script><style>p{}</style><iframe src="x">y</iframe> <span class="x">depois</span><img src=x onerror=alert(1)></p>';
    expect(print(parseShowNotes(html))).toBe("<p>Antes depois</p>");
  });

  it("drops every attribute but a safe href, and links that aren't web links", () => {
    const html =
      '<p onclick="x"><a href="javascript:alert(1)">mau</a> <a href=" JaVaScRiPt:alert(1)">mau</a> <a href="&#106;avascript:alert(1)">mau</a> <a>sem</a> <a href=\'http://exemplo.pt\' onmouseover="x">bom</a></p>';
    expect(print(parseShowNotes(html))).toBe("<p>mau mau mau sem <a href=http://exemplo.pt>bom</a></p>");
  });

  it("decodes entities in text once, so an encoded tag stays text", () => {
    expect(print(parseShowNotes("<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; mais</p>"))).toBe(
      "<p><script>alert(1)</script> & mais</p>",
    );
    const [p] = parseShowNotes("<p>&lt;b&gt;</p>");
    expect(p).toEqual({ type: "element", tag: "p", href: null, children: [{ type: "text", text: "<b>" }] });
  });

  it("closes what was left open, ignores stray closing tags, and accepts b and i as strong and em", () => {
    expect(print(parseShowNotes("<p>um <b>dois</p></li> <i>três"))).toBe("<p>um <strong>dois</strong></p> <em>três</em>");
  });

  it("never puts a link inside a link: a new one closes the open one, as browsers do", () => {
    expect(print(parseShowNotes('<p><a href="https://a.pt">um <a href="https://b.pt">dois</a> três</p>'))).toBe(
      "<p><a href=https://a.pt>um </a><a href=https://b.pt>dois</a> três</p>",
    );
  });

  it("treats plain text as text, and empty input as nothing", () => {
    expect(print(parseShowNotes("Só texto, sem marcas"))).toBe("Só texto, sem marcas");
    expect(parseShowNotes("")).toEqual([]);
    expect(parseShowNotes("   ")).toEqual([]);
  });
});
