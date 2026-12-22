/**
 * Dates and times for entries. Everything here works from an instant plus the
 * phone's UTC offset at that instant, never from ambient time-zone state, so the
 * rules can be tested exactly and daylight-saving changes need no special case.
 */

export interface Moment {
  /** Milliseconds since the Unix epoch. */
  ms: number;
  /** Local time minus UTC, in minutes: +420 in Jakarta, -210 in Newfoundland. */
  offsetMinutes: number;
}

export type Clock = () => Moment;

export const systemClock: Clock = () => {
  const now = new Date();
  return { ms: now.getTime(), offsetMinutes: -now.getTimezoneOffset() };
};

/** A Date whose UTC fields read as the local wall clock at `m`. */
function wallClock(m: Moment): Date {
  return new Date(m.ms + m.offsetMinutes * 60_000);
}

/**
 * W6, the day-boundary rule: the journal day ('YYYY-MM-DD') a moment belongs to.
 * Before `dayStartHour` on the wall clock it is still the previous day, so with
 * a 03:00 start, 02:59 on the 22nd belongs to the 21st. 0 means midnight.
 */
export function journalDay(m: Moment, dayStartHour: number): string {
  const wall = wallClock(m);
  if (wall.getUTCHours() < dayStartHour) {
    wall.setUTCDate(wall.getUTCDate() - 1);
  }
  return wall.toISOString().slice(0, 10);
}

/** ISO 8601 with offset, to the second: 2026-12-15T07:12:03+07:00. */
export function toIsoWithOffset(m: Moment): string {
  const sign = m.offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(m.offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${wallClock(m).toISOString().slice(0, 19)}${sign}${hh}:${mm}`;
}

/** 'HH:MM' as the clock read where the entry was written, wherever the phone is now. */
export function timeOfDay(isoWithOffset: string): string {
  return isoWithOffset.slice(11, 16);
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;

/**
 * A journal day as a quiet label: "tuesday, 22 december". The year is added when
 * it isn't the same as `today`'s.
 */
export function dayLabel(day: string, today: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const label = `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
  return day.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${date.getUTCFullYear()}`;
}

/** Weekday and month as in "Mon, 15 Dec 2026". */
const short = (name: string) => name[0]!.toUpperCase() + name.slice(1, 3);

/** The parts of a journal day, for dates that will be read outside the app. */
export function dayParts(day: string): { weekday: string; date: number; month: string; year: number } {
  const date = new Date(`${day}T00:00:00Z`);
  return {
    weekday: short(WEEKDAYS[date.getUTCDay()]!),
    date: date.getUTCDate(),
    month: short(MONTHS[date.getUTCMonth()]!),
    year: date.getUTCFullYear(),
  };
}

const DAY_MS = 24 * 60 * 60_000;

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** How many days a span covers, counting both ends. */
export function countDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

/** Leaving the app keeps an entry open this long after its last edit. */
export const CONTINUE_WITHIN_MS = 30 * 60_000;

/**
 * Whether reopening the app now should carry on with an entry last edited at
 * `lastEditMs`, or start a new one. Never carries on into a new journal day.
 */
export function canContinue(entry: { day: string; lastEditMs: number }, now: Moment, dayStartHour: number): boolean {
  return entry.day === journalDay(now, dayStartHour) && Math.abs(now.ms - entry.lastEditMs) <= CONTINUE_WITHIN_MS;
}
