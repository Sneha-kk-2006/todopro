export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function endOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function addDays(ts: number, days: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function atTime(ts: number, hours: number, minutes = 0): number {
  const d = new Date(ts);
  d.setHours(hours, minutes, 0, 0);
  return d.getTime();
}

export function isSameDay(a: number, b: number): boolean {
  return startOfDay(a) === startOfDay(b);
}

export function formatTime(ts: number): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(ts);
}

export function formatDateLabel(ts: number, now: number): string {
  const target = startOfDay(ts);
  const today = startOfDay(now);
  if (target === today) return 'Today';
  if (target === addDays(today, 1)) return 'Tomorrow';
  if (target === addDays(today, -1)) return 'Yesterday';

  const date = new Date(ts);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' as const }),
  }).format(ts);
}

/** e.g. "Today • 7:00 PM" */
export function formatDueLabel(ts: number, now: number): string {
  return `${formatDateLabel(ts, now)} • ${formatTime(ts)}`;
}

/** e.g. "today at 7:00 PM" — used inside sentences. */
export function formatDueInSentence(ts: number, now: number): string {
  const label = formatDateLabel(ts, now);
  const lowered =
    label === 'Today' || label === 'Tomorrow' || label === 'Yesterday'
      ? label.toLowerCase()
      : label;
  return `${lowered} at ${formatTime(ts)}`;
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local date as YYYY-MM-DD for <input type="date">. */
export function toDateInputValue(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Local time as HH:mm for <input type="time">. */
export function toTimeInputValue(ts: number): string {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Parses local date + time inputs into a timestamp, or null when invalid. */
export function fromDateTimeInputs(dateStr: string, timeStr: string): number | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!dateMatch || !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);
  if (hours > 23 || minutes > 59 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const d = new Date(year, month - 1, day, hours, minutes, 0, 0);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day ||
    d.getHours() !== hours ||
    d.getMinutes() !== minutes
  ) {
    return null;
  }
  return d.getTime();
}

export function todayAt7pm(now: number): number {
  return atTime(now, 19, 0);
}

export function tomorrowAt9am(now: number): number {
  return atTime(addDays(now, 1), 9, 0);
}

export function weekdayShort(ts: number): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(ts);
}

/** Parses a YYYY-MM-DD local date input into the start of that day. */
export function parseDateInput(dateStr: string): number | null {
  return fromDateTimeInputs(dateStr, '00:00');
}

export function isValidDateInput(dateStr: string): boolean {
  return parseDateInput(dateStr) !== null;
}

export function isValidTimeInput(timeStr: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!match) return false;
  return Number(match[1]) <= 23 && Number(match[2]) <= 59;
}

/** Adds calendar days to a YYYY-MM-DD string, returning a YYYY-MM-DD string. */
export function addDaysToDateInput(dateStr: string, days: number): string {
  const ts = parseDateInput(dateStr);
  if (ts === null) return dateStr;
  return toDateInputValue(addDays(ts, days));
}

export function formatDateKeyLabel(dateStr: string, now: number): string {
  const ts = parseDateInput(dateStr);
  if (ts === null) return dateStr;
  return formatDateLabel(ts, now);
}

export function formatDateKeyFull(dateStr: string): string {
  const ts = parseDateInput(dateStr);
  if (ts === null) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(ts);
}
