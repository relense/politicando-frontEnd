import { formatLongDate, formatTime, lisbonDay } from "@/lib/format";
/** The political calendar: kinds, districts and the calendar file, shared by the page and its buttons. */

export const AGENDA_KINDS = [
  "parliament",
  "committee",
  "government",
  "president",
  "party",
  "local",
  "election",
  "european",
  "media",
  "other",
] as const;
export type AgendaKind = (typeof AGENDA_KINDS)[number];

export const KIND_LABELS: Record<AgendaKind, { label: string; plural: string; color: string }> = {
  parliament: { label: "Parlamento", plural: "Parlamento", color: "var(--stage-approved)" },
  committee: { label: "Comissão parlamentar", plural: "Comissões", color: "var(--stage-law)" },
  government: { label: "Governo", plural: "Governo", color: "var(--stage-submitted)" },
  president: { label: "Presidente", plural: "Presidente", color: "var(--stage-president)" },
  party: { label: "Partido", plural: "Partidos", color: "var(--stage-debate)" },
  local: { label: "Autarquia", plural: "Autarquias", color: "var(--end-censure)" },
  election: { label: "Eleições", plural: "Eleições", color: "var(--stage-stopped)" },
  european: { label: "União Europeia", plural: "União Europeia", color: "var(--link)" },
  media: { label: "TV e rádio", plural: "TV e rádio", color: "var(--end-programme)" },
  other: { label: "Outro", plural: "Outros", color: "var(--muted)" },
};

export const isAgendaKind = (value: string): value is AgendaKind => (AGENDA_KINDS as readonly string[]).includes(value);

/** The districts and the autonomous regions, as the API names them in `place.district`. */
export const DISTRICTS = [
  "Aveiro",
  "Beja",
  "Braga",
  "Bragança",
  "Castelo Branco",
  "Coimbra",
  "Évora",
  "Faro",
  "Guarda",
  "Leiria",
  "Lisboa",
  "Portalegre",
  "Porto",
  "Santarém",
  "Setúbal",
  "Viana do Castelo",
  "Vila Real",
  "Viseu",
  "Açores",
  "Madeira",
] as const;

export type AgendaPlace = {
  name: string;
  address: string | null;
  municipality: string | null;
  district: string | null;
  lat: number | null;
  lng: number | null;
};

export type AgendaItem = {
  id: string;
  kind: AgendaKind;
  title: string;
  summary: string | null;
  /** An instant with its offset, or a bare day when `allDay`. */
  start: string;
  end: string | null;
  allDay: boolean;
  status: "scheduled" | "cancelled" | "postponed";
  place: AgendaPlace | null;
  /** Where to watch it live, such as ARTV or a party's channel. */
  online: { url: string; label: string | null } | null;
  /** Whether anyone can go, and how (registration, ID at the door, seats limited). */
  attend: { open: boolean; how: string | null; url: string | null };
  organizer: string | null;
  parties: { slug: string; acronym: string }[];
  sourceUrl: string | null;
  /** Chosen by the editors for the front page's box. */
  featured: boolean;
};

/** Where an all-day item ends in a calendar file: the next day, as the format counts it. */
const nextDay = (day: string) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

const icsDay = (day: string) => day.slice(0, 10).replaceAll("-", "");
const icsInstant = (value: string) =>
  new Date(value)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
const icsText = (text: string) =>
  text
    .replace(/\\/g, "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");

/** RFC 5545: lines of at most 75 octets, the rest on lines that start with a space; never inside a character. */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    // The first line takes 75 octets; the next ones 74 after their space.
    if (size + bytes > (parts.length === 0 ? 75 : 74)) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/** One event as an iCalendar file, for "Adicionar ao calendário". */
export function toIcs(item: AgendaItem, pageUrl: string, now = new Date()): string {
  const where = item.place ? placeLabel(item.place) : null;
  const notes = [item.summary, item.attend.how, item.online?.url ? `Em direto: ${item.online.url}` : null, pageUrl]
    .filter(Boolean)
    .join("\n\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Politicando//Agenda//PT",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${item.id}@politicando.pt`,
    `DTSTAMP:${icsInstant(now.toISOString())}`,
    ...(item.allDay
      ? [
          `DTSTART;VALUE=DATE:${icsDay(item.start)}`,
          `DTEND;VALUE=DATE:${icsDay(item.end ? nextDay(item.end.slice(0, 10)) : nextDay(item.start.slice(0, 10)))}`,
        ]
      : [`DTSTART:${icsInstant(item.start)}`, ...(item.end ? [`DTEND:${icsInstant(item.end)}`] : [])]),
    `SUMMARY:${icsText(item.title)}`,
    ...(where ? [`LOCATION:${icsText(where)}`] : []),
    ...(notes ? [`DESCRIPTION:${icsText(notes)}`] : []),
    `URL:${pageUrl}`,
    ...(item.status === "cancelled" ? ["STATUS:CANCELLED"] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** A map link for a place: its coordinates when known, else its address. */
export function mapUrl(place: AgendaPlace): string {
  if (place.lat !== null && place.lng !== null) {
    return `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=17/${place.lat}/${place.lng}`;
  }
  const query = [place.name, place.address, place.municipality].filter(Boolean).join(", ");
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}`;
}

/** "Assembleia da República, Palácio de São Bento, Lisboa": each part once, leaving out any already said by an earlier one. */
export function placeLabel(place: AgendaPlace): string {
  const parts: string[] = [];
  for (const part of [place.name, place.address, place.municipality]) {
    for (const piece of (part ?? "").split(/,\s*/)) {
      const text = piece.trim();
      if (text && !parts.some((seen) => seen.toLowerCase().includes(text.toLowerCase()))) parts.push(text);
    }
  }
  return parts.join(", ");
}

export type SummaryParts = {
  /** What is left to read, one item per line. */
  lines: string[];
  /** Speaking time per group, as the Parliament lists it ("PSD", "96 m"), and the total if given. */
  times: { who: string; minutes: number }[];
  total: number | null;
};

const MINUTES = /^(\d{1,4})\s*(m|min|minutos)\.?$/i;

/**
 * The Parliament's agenda arrives as one fragment per line: the order of business, then each group with its minutes
 * on the next line. This keeps the order of business, drops what the card already says (the title, "Ordem do dia", the hour)
 * and turns the minutes into pairs.
 */
export function summaryParts(summary: string, title: string): SummaryParts {
  const same = (a: string, b: string) => a.localeCompare(b, "pt", { sensitivity: "base" }) === 0;
  const raw = summary
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const lines: string[] = [];
  const times: { who: string; minutes: number }[] = [];
  let total: number | null = null;
  for (let index = 0; index < raw.length; index++) {
    const line = raw[index]!;
    const next = raw[index + 1];
    const minutes = next?.match(MINUTES);
    if (minutes && line.length <= 20) {
      if (/^total$/i.test(line)) total = Number(minutes[1]);
      else times.push({ who: line, minutes: Number(minutes[1]) });
      index++;
      continue;
    }
    if (same(line, title) || /^ordem do dia:?$/i.test(line) || /^\d{1,2}\s*h\s*\d{0,2}$/i.test(line)) continue;
    if (lines.some((seen) => same(seen, line))) continue;
    lines.push(line);
  }
  return { lines, times, total };
}

/**
 * The front page's «Próximo evento»: the editors' pick among what's still to come, else the soonest. The API lists what
 * hasn't ended, and a timed event without an end stays listed all day, so here: all-day ones count until their last
 * day is over, timed ones with an end while running, and those without an end only before they start.
 */
export function nextEventOf(items: AgendaItem[], now: number): AgendaItem | null {
  const today = lisbonDay(new Date(now).toISOString());
  const coming = items.filter((item) => {
    if (item.status === "cancelled") return false;
    if (item.allDay) {
      const last = lisbonDay(item.end ?? item.start) ?? item.start.slice(0, 10);
      return today !== null && last >= today;
    }
    const until = Date.parse(item.end ?? item.start);
    return Number.isFinite(until) && until > now;
  });
  return coming.find((item) => item.featured) ?? coming[0] ?? null;
}

/**
 * Over for the reader: a timed event that started more than an hour ago, unless its own end says it's still on.
 * /agenda hides these; «Mostrar os que já começaram» brings them back. All-day events stay all day.
 */
export function isOver(item: AgendaItem, now: number): boolean {
  if (item.allDay) return false;
  const start = Date.parse(item.start);
  if (!Number.isFinite(start) || start > now - 3_600_000) return false;
  const end = item.end ? Date.parse(item.end) : NaN;
  return !(Number.isFinite(end) && end > now);
}

/**
 * What /agenda lists from one page of the API, and the count above it. Hidden events (see isOver) are all today's, so
 * the page counts them from `upcoming` (the calendar's events: same filters, from today, every page) to say the same
 * total on every page and keep the toggle further on. Without it, only the first page can tell; later ones give no count.
 */
export function agendaListing(
  page: { items: AgendaItem[]; total: number | null },
  upcoming: AgendaItem[] | null,
  now: number,
  { started, further }: { started: boolean; further: boolean },
): { items: AgendaItem[]; total: number | null; hidden: number } {
  const hidden = upcoming
    ? upcoming.filter((item) => isOver(item, now)).length
    : further
      ? 0
      : page.items.filter((item) => isOver(item, now)).length;
  const items = started ? page.items : page.items.filter((item) => !isOver(item, now));
  const total = page.total === null || (!upcoming && further) ? null : started ? page.total : Math.max(0, page.total - hidden);
  return { items, total, hidden };
}

/** A month ("2026-12") in weeks from Monday, each day as "2026-12-01", null for the blanks before the 1st and after the last day. */
export function monthGrid(month: string): (string | null)[][] {
  const [year, number] = month.split("-").map(Number) as [number, number];
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  // getUTCDay: Sunday is 0; Monday first here.
  const blanks = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: blanks }, () => null),
    ...Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/** The day after "2026-12-31", as "2027-01-01". */
const dayAfter = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Each Lisbon day with its events: an all-day event over several days on each of them (at most a month). */
export function daysOfEvents(items: AgendaItem[]): Map<string, AgendaItem[]> {
  const days = new Map<string, AgendaItem[]>();
  const add = (day: string, item: AgendaItem) => days.set(day, [...(days.get(day) ?? []), item]);
  for (const item of items) {
    if (!item.allDay) {
      const day = lisbonDay(item.start);
      if (day) add(day, item);
      continue;
    }
    const last = item.end?.slice(0, 10) ?? item.start.slice(0, 10);
    let day = item.start.slice(0, 10);
    for (let count = 0; count < 31 && day <= last; count++, day = dayAfter(day)) add(day, item);
  }
  return days;
}

/** Running now: only between a known start and end, so a session whose end the Parliament doesn't give never says so. */
export function isLive(item: AgendaItem, now: number): boolean {
  if (item.allDay || item.status !== "scheduled" || !item.end) return false;
  const start = Date.parse(item.start);
  const end = Date.parse(item.end);
  return Number.isFinite(start) && Number.isFinite(end) && start <= now && now < end;
}

/** The Parliament's sessions running now or still to start, soonest first: what «Como assistir» says is coming on Canal Parlamento. */
export function nextBroadcasts(items: AgendaItem[], now: number, count: number): AgendaItem[] {
  return items
    .filter((item) => item.kind === "parliament" && item.status === "scheduled" && !item.allDay)
    .filter((item) => isLive(item, now) || Date.parse(item.start) > now)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .slice(0, count);
}

/** "14:30–17:00", "Todo o dia", or "Até 22 de novembro" for an event over several days. */
export function whenOf(item: AgendaItem): string {
  if (item.allDay) {
    const end = item.end?.slice(0, 10);
    // The year would wrap the narrow column; the day heading above already says it.
    return end && end !== item.start.slice(0, 10) ? `Até ${formatLongDate(end)?.replace(/ de \d{4}$/, "")}` : "Todo o dia";
  }
  const start = formatTime(item.start);
  const end = item.end && lisbonDay(item.end) === lisbonDay(item.start) ? formatTime(item.end) : null;
  return end ? `${start}–${end}` : (start ?? "");
}
