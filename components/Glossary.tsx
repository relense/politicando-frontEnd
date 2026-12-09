"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";

/**
 * A term with a "?" that explains it. A button, so it opens with a tap on a phone as well as a click or the keyboard;
 * the explanation shows under the term, in the flow of the page (no floating box to fall off a narrow screen), and
 * closes with the button again, Escape, or a tap anywhere else.
 */
export function Term({ children, term, explain }: { children: ReactNode; term: string; explain: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    // On click, not pointerdown: closing first would move the page under the pointer and lose a click on another «?».
    document.addEventListener("click", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("click", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <span ref={box}>
      {children}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`O que é ${term}?`}
        onClick={() => setOpen((value) => !value)}
        className="ml-1 inline-flex size-6 items-center justify-center rounded-full border border-line align-middle font-mono text-[11px] font-bold normal-case tracking-normal text-muted hover:bg-surface hover:text-ink"
        // The "?" drawn by CSS: the button's name is its aria-label, and the page's text doesn't read "Valor contratado?".
      >
        <span aria-hidden="true" className="before:content-['?']" />
      </button>
      {/* In the page only while open, so its text isn't part of the page's text when closed. */}
      {open && (
        <span
          id={id}
          role="note"
          className="mt-1 block max-w-xs rounded-lg border border-line bg-paper p-2 text-left font-sans text-xs font-normal normal-case leading-relaxed tracking-normal text-ink"
        >
          {explain}
        </span>
      )}
    </span>
  );
}
