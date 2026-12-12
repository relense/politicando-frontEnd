const LISBON = "Europe/Lisbon";
const dateTimeFormatter = new Intl.DateTimeFormat("pt-PT", {
  timeZone: LISBON,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parse(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parts(date: Date): Record<string, string> {
  return Object.fromEntries(dateTimeFormatter.formatToParts(date).map((part) => [part.type, part.value]));
}

/** Fixed timezone, so server and browser render the same text. */
export function formatDateTime(value: string | null | undefined): string | null {
  const date = parse(value);
  if (!date) return null;
  const p = parts(date);
  return `${p.day}-${p.month}-${p.year} | ${p.hour}:${p.minute}`;
}

export function formatDate(value: string | null | undefined): string | null {
  const date = parse(value);
  if (!date) return null;
  const p = parts(date);
  return `${p.day}-${p.month}-${p.year}`;
}

/** "09/12/2026": a sync time read in Lisbon, a plain "YYYY-MM-DD" day as itself. */
export function formatSlashDate(value: string | null | undefined): string | null {
  const day = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (day) return `${day[3]}/${day[2]}/${day[1]}`;
  const date = parse(value);
  if (!date) return null;
  const p = parts(date);
  return `${p.day}/${p.month}/${p.year}`;
}

/** "há 5 min", "há 3 h", "há 2 dias"; a plain date after a week. */
export function formatRelative(value: string | null | undefined, now: number): string | null {
  const date = parse(value);
  if (!date) return null;
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? "há 1 dia" : `há ${days} dias`;
  return formatDate(value);
}

export function excerpt(content: string, length = 210): string {
  if (content.length <= length) return content;
  return `${content.slice(0, length).trimEnd()}…`;
}

/** How much of an outlet's text we show: a short teaser, so the article itself stays the outlet's (their rights over it). */
export const EXCERPT_LENGTH = 150;

/**
 * An outlet's excerpt cut to {@link EXCERPT_LENGTH} characters at most, "…" included, at a word boundary (a hard cut
 * only when one word fills most of it). Applied in the mappers, so the full text never reaches a page or its payload.
 */
export function newsExcerpt(text: string, length = EXCERPT_LENGTH): string {
  if (text.length <= length) return text;
  const cut = text.slice(0, length);
  const space = cut.lastIndexOf(" ");
  const head = space >= length * 0.6 ? cut.slice(0, space) : cut.slice(0, length - 1);
  return `${head.replace(/[\s,;:.\-–—]+$/u, "")}…`;
}

export function commentsLabel(count: number): string {
  if (count === 0) return "Comentários";
  return count === 1 ? "1 Comentário" : `${count} Comentários`;
}

/** The feed link: always the number, so a reader sees at a glance which news has a conversation. */
export function commentLinkLabel(count: number): string {
  return count === 1 ? "1 comentário" : `${formatNumber(count)} comentários`;
}

/** A post's reads: the API counts one per reader per post per day. */
export function readsLabel(count: number): string {
  return count === 1 ? "1 leitura" : `${formatNumber(count)} leituras`;
}

export function repliesLabel(count: number): string {
  return count === 1 ? "1 resposta" : `${count} respostas`;
}

const longFormatter = new Intl.DateTimeFormat("pt-PT", {
  timeZone: LISBON,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "Sábado, 14 de novembro de 2026, 17:59", for the article page. */
export function formatLongDateTime(value: string | null | undefined): string | null {
  const date = parse(value);
  if (!date) return null;
  const p = Object.fromEntries(longFormatter.formatToParts(date).map((part) => [part.type, part.value]));
  const weekday = p.weekday!.charAt(0).toUpperCase() + p.weekday!.slice(1);
  return `${weekday}, ${p.day} de ${p.month} de ${p.year}, ${p.hour}:${p.minute}`;
}

const dayFormatter = new Intl.DateTimeFormat("pt-PT", {
  timeZone: LISBON,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function dayParts(date: Date): Record<string, string> {
  return Object.fromEntries(dayFormatter.formatToParts(date).map((part) => [part.type, part.value]));
}

/** The Lisbon calendar day, as "2026-11-14", for grouping the feed by day. */
export function lisbonDay(value: string | null | undefined): string | null {
  const date = parse(value);
  if (!date) return null;
  const p = parts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/**
 * The Lisbon calendar day `offset` days from now's ("YYYY-MM-DD"). By the calendar, not by 24-hour steps: the days the
 * clocks change have 23 or 25 hours.
 */
export function lisbonDayFrom(now: number, offset: number): string {
  const [year, month, day] = lisbonDay(new Date(now).toISOString())!.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + offset)).toISOString().slice(0, 10);
}

/** A route param decoded once more ("%" alone, or a broken escape, would throw a URIError): null when it can't be. */
export function decodeParam(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** "Hoje · sábado, 14 de novembro", "Ontem · …", "Amanhã · …", or just the date; the year only when it isn't this year. */
export function formatDayHeading(value: string | null | undefined, now: number): string | null {
  const date = parse(value);
  if (!date) return null;
  const p = dayParts(date);
  const today = lisbonDayFrom(now, 0);
  const yesterday = lisbonDayFrom(now, -1);
  const tomorrow = lisbonDayFrom(now, 1);
  const day = lisbonDay(value);
  const label = `${p.weekday}, ${p.day} de ${p.month}${p.year !== dayParts(new Date(now)).year ? ` de ${p.year}` : ""}`;
  if (day === today) return `Hoje · ${label}`;
  if (day === yesterday) return `Ontem · ${label}`;
  if (day === tomorrow) return `Amanhã · ${label}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** "19:38" in Lisbon time, for items already grouped by day. */
export function formatTime(value: string | null | undefined): string | null {
  const date = parse(value);
  if (!date) return null;
  const p = parts(date);
  return `${p.hour}:${p.minute}`;
}

/** "5 de junho de 2025", for dates such as when a Government took office. Date-only values are read as such. */
export function formatLongDate(value: string | null | undefined): string | null {
  // "2025-06-05" would be midnight UTC; noon keeps it on the same day in Lisbon.
  const date = parse(value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : value);
  if (!date) return null;
  const p = dayParts(date);
  return `${p.day} de ${p.month} de ${p.year}`;
}

/** "maio de 2022": a day read as its month and year. */
export const formatMonthYear = (value: string | null | undefined) => formatLongDate(value)?.replace(/^\d+ de /, "") ?? null;

/**
 * How long a post has been held, from its first day ("YYYY-MM-DD") to `today`: "4 meses", "1 ano e 3 meses",
 * "menos de um mês". Whole months, rounded down, so it's never overstated. Null for a missing, broken or future date.
 */
export function formatTenure(since: string | null | undefined, today: Date): string | null {
  const match = since ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(since) : null;
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  // Lisbon's date, not the server's.
  const [nowYear, nowMonth, nowDay] = lisbonDayFrom(today.getTime(), 0).split("-").map(Number) as [number, number, number];
  let months = (nowYear - year) * 12 + (nowMonth - month);
  if (nowDay < day) months--;
  if (months < 0 || (months === 0 && Date.UTC(year, month - 1, day) > Date.UTC(nowYear, nowMonth - 1, nowDay))) return null;
  if (months === 0) return "menos de um mês";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const yearsText = years === 1 ? "1 ano" : `${years} anos`;
  const monthsText = rest === 1 ? "1 mês" : `${rest} meses`;
  if (years === 0) return monthsText;
  return rest === 0 ? yearsText : `${yearsText} e ${monthsText}`;
}

const numberFormatter = new Intl.NumberFormat("pt-PT", { useGrouping: "always" });
const percentFormatter = new Intl.NumberFormat("pt-PT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "1 971 558", with Portuguese grouping. */
export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

/** "32,5%". */
export function formatPercent(value: number | null | undefined): string | null {
  return value === null || value === undefined ? null : `${percentFormatter.format(value)}%`;
}

/** Lowercase without accents, so "agueda" finds "Águeda" and "joao" finds "João". */
export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const weekdayFormatter = new Intl.DateTimeFormat("pt-PT", { weekday: "long", timeZone: "Europe/Lisbon" });

/** "Segunda-feira, 16 de novembro de 2026 · 09:39", in Lisbon time. */
export function formatFullDateTime(value: string | null | undefined): string | null {
  const date = parse(value);
  if (!date) return null;
  const weekday = weekdayFormatter.format(date);
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${formatLongDate(value)} · ${formatTime(value)}`;
}

/** "dom., 15 nov. · 21:41": the day and time on a news card, so the date is never lost while scrolling. */
export function formatCardWhen(value: string | null | undefined): string | null {
  const date = parse(value);
  if (!date) return null;
  const p = dayParts(date);
  return `${p.weekday!.slice(0, 3)}., ${p.day} ${p.month!.slice(0, 3)}. · ${formatTime(value)}`;
}
