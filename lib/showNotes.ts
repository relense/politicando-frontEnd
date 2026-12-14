import { decodeEntities as decode } from "#decode-entities";
import { safeHttpUrl } from "@/lib/api/mappers";

/**
 * A podcast episode's show notes (`descriptionHtml`, backend docs/podcast-api.md), read into a small tree that React
 * renders as elements: no HTML string ever reaches the page. Only these tags are kept, and only `href` on links (web
 * addresses only); any other tag is dropped but keeps its text, and scripts, styles and frames go with their content.
 */
export type ShowTag = "p" | "a" | "ul" | "ol" | "li" | "strong" | "em" | "br";
export type ShowNode = { type: "text"; text: string } | { type: "element"; tag: ShowTag; href: string | null; children: ShowNode[] };

const ALLOWED: Record<string, ShowTag> = {
  p: "p",
  a: "a",
  ul: "ul",
  ol: "ol",
  li: "li",
  strong: "strong",
  em: "em",
  br: "br",
  b: "strong",
  i: "em",
};
/** Dropped with everything inside them. */
const DROPPED = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "template",
  "noscript",
  "svg",
  "math",
  "textarea",
  "title",
  "head",
]);

const TOKEN = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</g;

function hrefOf(attributes: string): string | null {
  const match = attributes.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i);
  if (!match) return null;
  const value = decode(match[1] ?? match[2] ?? match[3] ?? "").trim();
  return safeHttpUrl(value);
}

export function parseShowNotes(html: string): ShowNode[] {
  const root: ShowNode[] = [];
  const stack: { tag: ShowTag; node: Extract<ShowNode, { type: "element" }> }[] = [];
  const children = () => (stack.length > 0 ? stack[stack.length - 1]!.node.children : root);
  let dropping: string | null = null;

  for (const match of html.matchAll(TOKEN)) {
    const [token, rawName, attributes = ""] = match;
    const name = rawName?.toLowerCase();
    const closing = token.startsWith("</");
    if (dropping) {
      if (closing && name === dropping) dropping = null;
      continue;
    }
    if (token.startsWith("<!--")) continue;
    if (!name) {
      // Text (or a lone "<"): entities decoded once, so an encoded tag stays text.
      const text = decode(token);
      if (text) children().push({ type: "text", text });
      continue;
    }
    if (DROPPED.has(name)) {
      if (!closing && !/\/\s*$/.test(attributes)) dropping = name;
      continue;
    }
    const tag = ALLOWED[name];
    if (!tag) continue;
    if (tag === "br") {
      if (!closing) children().push({ type: "element", tag, href: null, children: [] });
      continue;
    }
    if (closing) {
      // Close up to the matching open tag; a stray closing tag changes nothing.
      const at = stack.map((entry) => entry.tag).lastIndexOf(tag);
      if (at !== -1) stack.length = at;
      continue;
    }
    // A link inside a link isn't valid HTML: like the browser, a new one closes the one still open.
    if (tag === "a") {
      const open = stack.map((entry) => entry.tag).lastIndexOf("a");
      if (open !== -1) stack.length = open;
    }
    const node: Extract<ShowNode, { type: "element" }> = {
      type: "element",
      tag,
      href: tag === "a" ? hrefOf(attributes) : null,
      children: [],
    };
    children().push(node);
    stack.push({ tag, node });
  }
  const tree = unwrapDeadLinks(root);
  return tree.every((node) => node.type === "text" && !node.text.trim()) ? [] : tree;
}

/** A link without a web address is just its text. */
function unwrapDeadLinks(nodes: ShowNode[]): ShowNode[] {
  return nodes.flatMap((node) => {
    if (node.type === "text") return [node];
    const children = unwrapDeadLinks(node.children);
    return node.tag === "a" && !node.href ? children : [{ ...node, children }];
  });
}
