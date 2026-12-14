"use client";

import { useId, useMemo, useState } from "react";
import { daysOfEvents, KIND_LABELS, monthGrid, placeLabel, whenOf, type AgendaItem } from "@/lib/agenda";
import { formatLongDate, formatMonthYear } from "@/lib/format";

const WEEKDAYS = [
  { short: "S", long: "segunda-feira" },
  { short: "T", long: "terça-feira" },
  { short: "Q", long: "quarta-feira" },
  { short: "Q", long: "quinta-feira" },
  { short: "S", long: "sexta-feira" },
  { short: "S", long: "sábado" },
  { short: "D", long: "domingo" },
];

/** "2026-12" one month on (or back). */
function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(year, number - 1 + by, 1));
  return date.toISOString().slice(0, 7);
}

/**
 * The agenda's month at a glance, in the side column: a dot on each day with events, and a click opens that day's
 * events under the calendar. Only today and later: the API never returns past events. `until`: the last day the
 * events cover (null: all of them came), so a later day isn't shown as empty when it simply wasn't loaded.
 */
export function AgendaCalendar({ items, today, until }: { items: AgendaItem[]; today: string; until: string | null }) {
  const ids = useId();
  const days = useMemo(() => daysOfEvents(items), [items]);
  const first = today.slice(0, 7);
  const lastDay = until ?? [...days.keys()].sort().at(-1) ?? today;
  const last = lastDay.slice(0, 7) < first ? first : lastDay.slice(0, 7);
  const [month, setMonth] = useState(first);
  const [open, setOpen] = useState<string | null>(null);
  const known = (day: string) => day >= today && (until === null || day <= until);
  const chosen = open ? (days.get(open) ?? []) : [];
  const title = formatMonthYear(`${month}-01`) ?? month;
  const panelId = `${ids}-dia`;

  return (
    <section aria-labelledby={`${ids}-titulo`} className="rounded-2xl border border-line p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id={`${ids}-titulo`} className="font-mono text-xs font-bold uppercase tracking-widest">
          Calendário
        </h2>
        <div className="flex items-center gap-1 font-mono text-xs">
          <button
            type="button"
            aria-label="Mês anterior"
            disabled={month <= first}
            onClick={() => setMonth(shiftMonth(month, -1))}
            className="flex size-8 items-center justify-center rounded-full hover:bg-surface disabled:opacity-30 disabled:hover:bg-transparent"
          >
            ←
          </button>
          <span aria-live="polite" className="min-w-[7.5rem] text-center font-bold first-letter:uppercase">
            {title}
          </span>
          <button
            type="button"
            aria-label="Mês seguinte"
            disabled={month >= last}
            onClick={() => setMonth(shiftMonth(month, 1))}
            className="flex size-8 items-center justify-center rounded-full hover:bg-surface disabled:opacity-30 disabled:hover:bg-transparent"
          >
            →
          </button>
        </div>
      </div>

      <table className="w-full table-fixed text-center font-mono text-xs">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((weekday) => (
              <th key={weekday.long} scope="col" abbr={weekday.long} className="pb-1 font-normal text-muted">
                {weekday.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month).map((week) => (
            <tr key={week.find(Boolean)}>
              {week.map((day, index) => {
                if (!day) return <td key={`vazio-${index}`} />;
                const count = known(day) ? (days.get(day)?.length ?? 0) : 0;
                const number = Number(day.slice(8));
                const isToday = day === today;
                return (
                  <td key={day} className="p-0.5">
                    {count > 0 ? (
                      <button
                        type="button"
                        aria-label={`${formatLongDate(day)}: ${count === 1 ? "1 evento" : `${count} eventos`}`}
                        aria-expanded={open === day}
                        aria-controls={panelId}
                        onClick={() => setOpen(open === day ? null : day)}
                        className={`relative flex h-9 w-full flex-col items-center justify-center rounded-lg font-bold ${
                          open === day ? "bg-ink text-paper" : "hover:bg-surface"
                        } ${isToday && open !== day ? "outline outline-1 outline-ink" : ""}`}
                      >
                        {number}
                        <span aria-hidden="true" className="mt-0.5 size-1.5 rounded-full bg-[var(--stage-approved)]" />
                      </button>
                    ) : (
                      <span
                        className={`flex h-9 items-center justify-center rounded-lg ${day < today ? "text-muted" : ""} ${
                          isToday ? "outline outline-1 outline-ink" : ""
                        }`}
                      >
                        {number}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div id={panelId} hidden={!open}>
        {open && (
          <div
            role="region"
            aria-label={`Eventos de ${formatLongDate(open)}`}
            onKeyDown={(event) => {
              if (event.key === "Escape") setOpen(null);
            }}
            className="mt-3 rounded-xl border border-line bg-surface p-3"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-mono text-xs font-bold">{formatLongDate(open)}</p>
              <button
                type="button"
                onClick={() => setOpen(null)}
                className="-mr-1 -mt-1 rounded px-1.5 py-0.5 font-mono text-xs text-muted hover:bg-paper hover:text-ink"
              >
                Fechar
              </button>
            </div>
            <ul className="mt-2 flex flex-col gap-3">
              {chosen.map((item) => {
                const kind = KIND_LABELS[item.kind];
                const off = item.status !== "scheduled";
                return (
                  <li key={item.id} className="border-l-2 pl-2 text-sm" style={{ borderLeftColor: kind.color }}>
                    <p className="font-mono text-[11px] text-muted">
                      <span className="font-bold text-ink">{whenOf(item)}</span> · {kind.label}
                      {item.status === "cancelled" && " · Cancelado"}
                      {item.status === "postponed" && " · Adiado"}
                    </p>
                    <p className={`font-bold leading-snug ${off ? "line-through" : ""}`}>{item.title}</p>
                    {item.place && <p className="text-xs text-muted">{placeLabel(item.place)}</p>}
                    {item.online && !off && (
                      <a
                        href={item.online.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-0.5 inline-block font-mono text-xs font-bold text-link underline"
                      >
                        Ver em direto{item.online.label ? ` · ${item.online.label}` : ""} ↗
                        <span className="sr-only"> (abre num novo separador)</span>
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
