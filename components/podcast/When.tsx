"use client";

import { useSyncExternalStore } from "react";
import { lisbonDay, lisbonDayFrom } from "@/lib/format";

const noSubscribe = () => () => {};
/** Today and yesterday (Lisbon), in the browser only: a page cached yesterday mustn't say "hoje". */
function useDays(): { today: string; yesterday: string } | null {
  const minute = useSyncExternalStore(
    noSubscribe,
    () => Math.floor(Date.now() / 60_000),
    () => null,
  );
  if (minute === null) return null;
  return { today: lisbonDayFrom(minute * 60_000, 0), yesterday: lisbonDayFrom(minute * 60_000, -1) };
}

/** «Novo · hoje» on the day it comes out; nothing otherwise. */
export function NewToday({ publishedAt }: { publishedAt: string | null }) {
  const days = useDays();
  if (!days || !publishedAt || lisbonDay(publishedAt) !== days.today) return null;
  return (
    <span className="shrink-0 whitespace-nowrap rounded-full bg-[#1db954] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-black">
      Novo · hoje
    </span>
  );
}

/** «Hoje · » or «Ontem · » before a day's name, once the browser knows the day. */
export function DayPrefix({ publishedAt }: { publishedAt: string | null }) {
  const days = useDays();
  const day = lisbonDay(publishedAt);
  if (!days || !day) return null;
  return day === days.today ? <>Hoje · </> : day === days.yesterday ? <>Ontem · </> : null;
}
