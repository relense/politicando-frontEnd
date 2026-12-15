"use client";

import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { PartyDrawer } from "./PartyDrawer";
import { SearchPalette } from "./SearchPalette";
import { AccountMenu } from "./account/AccountMenu";

const noSubscription = () => () => {};
const shortcutLabel = () => (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘K" : "Ctrl K");

export function Header() {
  const drawerRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLDialogElement>(null);
  // "⌘K" on Apple devices, "Ctrl K" elsewhere: known only in the browser, so nothing in the server's HTML.
  const shortcut = useSyncExternalStore(noSubscription, shortcutLabel, () => null);

  useEffect(() => {
    // ⌘K or Ctrl+K anywhere; "/" when the reader isn't typing in a box.
    function onKey(event: KeyboardEvent) {
      const dialog = searchRef.current;
      if (!dialog || dialog.open) return;
      const target = event.target as HTMLElement | null;
      const typing = target?.closest("input, textarea, select, [contenteditable='true']");
      const command = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      if (command || (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey)) {
        // Another dialog open (the menu, a form): leave it be.
        if (document.querySelector("dialog[open]")) return;
        event.preventDefault();
        dialog.showModal();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper">
      <div className="mx-auto grid h-14 w-full max-w-[96rem] grid-cols-[1fr_auto_1fr] items-center px-4">
        {/* Desktop has the sections column, so the menu is only for smaller screens. */}
        <button
          type="button"
          aria-label="Abrir menu"
          aria-haspopup="dialog"
          onClick={() => drawerRef.current?.showModal()}
          className="-ml-2 flex size-10 items-center justify-center justify-self-start rounded hover:bg-surface lg:hidden"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <Link href="/" className="col-start-2 justify-self-center font-logo text-lg font-bold tracking-[0.2em]">
          {/* The first letter in the icon's gold, as on the browser tab. */}
          <span className="text-brand">P</span>OLITICANDO
        </Link>
        <div className="col-start-3 flex items-center gap-2 justify-self-end">
          {/* Desktop has the sections column; phones have the menu. */}
          <Link href="/parlamento" className="hidden rounded px-2 py-1.5 font-mono text-sm font-bold hover:bg-surface sm:block lg:hidden">
            Parlamento
          </Link>
          {/* The site's search, on every page: a field-like button from lg, the icon below. Without JavaScript, /procurar. */}
          <Link
            href="/procurar"
            data-no-progress
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+K Meta+K /"
            onClick={(event) => {
              event.preventDefault();
              searchRef.current?.showModal();
            }}
            className="flex size-10 items-center justify-center gap-2 rounded-full hover:bg-surface lg:h-9 lg:w-56 lg:justify-start lg:border lg:border-line lg:px-3.5 lg:text-sm lg:text-muted"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-current stroke-2 lg:size-4">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-4-4" />
            </svg>
            <span className="sr-only lg:not-sr-only lg:flex-1">Procurar…</span>
            {shortcut && (
              <kbd aria-hidden="true" className="hidden rounded-full border border-line px-2 font-mono text-[11px] lg:inline">
                {shortcut}
              </kbd>
            )}
          </Link>
          {/* The account (the theme moved into its menu, and into the sections menu without one). */}
          <AccountMenu />
        </div>
      </div>
      <PartyDrawer ref={drawerRef} />
      <SearchPalette ref={searchRef} />
    </header>
  );
}
