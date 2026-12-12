/**
 * The browser's own HTML parser decodes entities, so the pages don't ship `he` (see lib/decodeEntities.ts). A
 * textarea's content is plain text to the parser: no element, script or image is ever created from it.
 */
let area: HTMLTextAreaElement | null = null;

export function decodeEntities(value: string): string {
  if (!value.includes("&")) return value;
  area ??= document.createElement("textarea");
  area.innerHTML = value;
  return area.value;
}
