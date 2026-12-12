import { decode } from "he";

/**
 * HTML entities in outlets' text ("&quot;", "&#8211;") as characters. On the server, `he` (every named entity); the
 * browser gets lib/decodeEntities.browser.ts instead (package.json "imports"), which uses its own parser and keeps
 * `he`'s ~100 KB table out of the pages' JavaScript. Always rendered as text afterwards, never as HTML.
 */
export const decodeEntities = (value: string): string => decode(value);
