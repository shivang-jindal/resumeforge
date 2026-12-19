/**
 * Dates as they appear in a resume: YYYY, YYYY-MM, YYYY-MM-DD, or Present.
 * Everything here is pure; no clock is read.
 */

export interface DatePoint {
  year: number;
  month: number;
  day: number;
}

export type ParsedDate = DatePoint | "present";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Parse a resume date. Returns null when the value is not a supported format. */
export function parseDateValue(value: string): ParsedDate | null {
  const text = value.trim();
  if (/^(present|current|now)$/i.test(text)) return "present";
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = match[2] === undefined ? 1 : Number(match[2]);
  const day = match[3] === undefined ? 1 : Number(match[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function dateKey(point: DatePoint): number {
  return point.year * 10000 + point.month * 100 + point.day;
}

/** Human-readable date used by the renderers: "2022-04" -> "Apr 2022". */
export function formatDate(value: string): string {
  const parsed = parseDateValue(value);
  if (parsed === null) return value.trim();
  if (parsed === "present") return "Present";
  // A year-only date has no month; do not invent January.
  if (/^\d{4}$/.test(value.trim())) return String(parsed.year);
  const month = MONTHS[parsed.month - 1] ?? String(parsed.month);
  return `${month} ${parsed.year}`;
}

/** "2022-04" + "Present" -> "Apr 2022 - Present". Empty parts are dropped. */
export function formatDateRange(start: string, end: string): string {
  const from = formatDate(start);
  const to = formatDate(end);
  if (from && to) return `${from} - ${to}`;
  return from || to;
}
