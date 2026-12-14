"use client";

import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { GLOSSARY, meaningIn, type GlossaryKey } from "@/lib/glossary";

/** How long the pointer rests on a word before its meaning shows: long enough that passing over it opens nothing. */
export const HOVER_DELAY_MS = 400;

/**
 * A word with its meaning, for anyone to learn as they read. The word is underlined with dots; resting the pointer on it
 * shows what it means. With a mouse, a click shows it at once and it still closes when the pointer leaves; a tap (on a
 * phone) or the keyboard keeps it open until a second press, Escape or a tap elsewhere. The meaning floats under the
 * word, moved left when it would cross the screen's edge.
 *
 * `id` takes the meaning from the site's glossary (`lib/glossary.ts`); `explain` gives one directly (the API's, for
 * instance). With no meaning, it's just the word.
 */
export function Term({ children, id, explain }: { children: ReactNode; id?: GlossaryKey; explain?: string | null }) {
  const meaning = explain ?? (id ? GLOSSARY[id] : null);
  const [open, setOpen] = useState<"hover" | "pinned" | null>(null);
  const [shift, setShift] = useState(0);
  const tipId = useId();
  const box = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // What pressed the word last: a mouse click shouldn't leave the meaning stuck open on a desktop.
  const pressedBy = useRef<string | null>(null);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => cancel, []);

  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    // On click, not pointerdown: closing first would move the page under the pointer and lose a click on another word.
    document.addEventListener("click", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("click", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  // Kept on the screen: a word near the right edge opens its meaning further left.
  useLayoutEffect(() => {
    if (!open || !tip.current) return setShift(0);
    const over = tip.current.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
    setShift(over > 0 ? over : 0);
  }, [open]);

  if (!meaning) return <>{children}</>;

  return (
    <span
      ref={box}
      className="relative inline"
      // On the word and its meaning together, so the pointer can move onto the meaning to read it (WCAG 1.4.13).
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse" || open) return;
        cancel();
        timer.current = setTimeout(() => setOpen("hover"), HOVER_DELAY_MS);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "mouse") return;
        cancel();
        setOpen((now) => (now === "hover" ? null : now));
      }}
    >
      <button
        type="button"
        aria-expanded={open !== null}
        aria-describedby={open ? tipId : undefined}
        onPointerDown={(event) => {
          pressedBy.current = event.pointerType;
        }}
        onClick={(event) => {
          const mouse = pressedBy.current === "mouse" && event.detail > 0;
          pressedBy.current = null;
          cancel();
          if (mouse) return setOpen((now) => now ?? "hover");
          setOpen((now) => (now === "pinned" ? null : "pinned"));
        }}
        className="cursor-help text-left underline decoration-dotted decoration-from-font underline-offset-4 [color:inherit] [font:inherit] [letter-spacing:inherit] [text-transform:inherit]"
      >
        {children}
      </button>
      {/* In the page only while open, so its text isn't part of the page's text when closed. The top padding bridges
          the gap, so the pointer doesn't leave on its way down to the meaning. */}
      {open && (
        <span
          ref={tip}
          style={shift ? { transform: `translateX(-${shift}px)` } : undefined}
          className="absolute left-0 top-full z-40 block w-max max-w-[min(18rem,calc(100vw-1rem))] pt-1"
        >
          <span
            id={tipId}
            role="tooltip"
            className="block rounded-lg border border-line bg-paper p-2.5 text-left font-sans text-sm font-normal normal-case leading-snug tracking-normal text-ink shadow-lg"
          >
            {meaning}
          </span>
        </span>
      )}
    </span>
  );
}

/** A phrase from the API ("Votação na generalidade"), dotted when the glossary explains the step it names. */
export function Explained({ children }: { children: string }) {
  const id = meaningIn(children);
  return id ? <Term id={id}>{children}</Term> : <>{children}</>;
}
