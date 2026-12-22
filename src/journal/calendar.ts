/** The two-tap calendar: tap the first day, tap the last day. */
import type { DayRange } from '@/export/range';

/** 'YYYY-MM' */
export type Month = string;

export const monthOf = (day: string): Month => day.slice(0, 7);

export function shiftMonth(month: Month, by: number): Month {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
}

/** The month's days in weeks from Monday, with null outside the month. */
export function monthWeeks(month: Month): (string | null)[][] {
  const [year, number] = month.split('-').map(Number) as [number, number];
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const before = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: before }, () => null);
  for (let date = 1; date <= length; date++) cells.push(`${month}-${String(date).padStart(2, '0')}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/** `complete` is false after the first tap; until the second, it is a range of one day. */
export interface PickedRange extends DayRange {
  complete: boolean;
}

export function pickDay(picked: PickedRange | null, day: string): PickedRange {
  if (!picked || picked.complete) return { from: day, to: day, complete: false };
  return day < picked.from ? { from: day, to: picked.from, complete: true } : { from: picked.from, to: day, complete: true };
}
