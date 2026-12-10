import { searchQuery } from "@/lib/searchSections";

/** The reader's last searches, kept in their browser only (never sent anywhere): the palette shows them when empty. */
type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

const KEY = "recent-searches";
const KEPT = 5;

export function readRecent(storage: Storage | null): string[] {
  try {
    const value: unknown = JSON.parse(storage?.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").slice(0, KEPT) : [];
  } catch {
    return [];
  }
}

function write(storage: Storage | null, list: string[]) {
  try {
    storage?.setItem(KEY, JSON.stringify(list.slice(0, KEPT)));
  } catch {
    // Storage full or blocked: the list just isn't kept.
  }
}

const same = (a: string, b: string) => a.toLocaleLowerCase("pt") === b.toLocaleLowerCase("pt");

/** Newest first; the same words once, as last typed. */
export function addRecent(storage: Storage | null, input: string): void {
  const q = searchQuery(input);
  if (!q) return;
  write(storage, [q, ...readRecent(storage).filter((item) => !same(item, q))]);
}

export function removeRecent(storage: Storage | null, q: string): void {
  write(
    storage,
    readRecent(storage).filter((item) => !same(item, q)),
  );
}

export function clearRecent(storage: Storage | null): void {
  try {
    storage?.removeItem(KEY);
  } catch {
    // Blocked storage: nothing was kept anyway.
  }
}

/** The browser's storage, or null where there's none (the server, or storage blocked). */
export function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
