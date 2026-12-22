/** E1: which days to export, and how a span of days is named. */
import { addDays, countDays, dayParts } from '@/journal/time';

/** Journal days, both included. */
export interface DayRange {
  from: string;
  to: string;
}

export type RangeChoice = 'today' | 'last-7' | 'last-30' | 'this-month' | 'custom' | 'all';

export const RANGE_CHOICES: readonly { value: RangeChoice; label: string }[] = [
  { value: 'today', label: 'today' },
  { value: 'last-7', label: 'last 7 days' },
  { value: 'last-30', label: 'last 30 days' },
  { value: 'this-month', label: 'this month' },
  { value: 'custom', label: 'custom' },
  { value: 'all', label: 'all time' },
];

/** The days behind a preset. "Last 7 days" is today and the 6 before it. */
export function presetRange(preset: Exclude<RangeChoice, 'custom' | 'all'>, today: string): DayRange {
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'last-7':
      return { from: addDays(today, -6), to: today };
    case 'last-30':
      return { from: addDays(today, -29), to: today };
    case 'this-month':
      return { from: `${today.slice(0, 8)}01`, to: today };
  }
}

/** "21 Dec 2026", "15–21 Dec 2026", "28 Nov – 4 Dec 2026" or "28 Dec 2026 – 3 Jan 2027". */
export function rangeTitle({ from, to }: DayRange): string {
  const a = dayParts(from);
  const b = dayParts(to);
  const end = `${b.date} ${b.month} ${b.year}`;
  if (from === to) return end;
  if (a.year !== b.year) return `${a.date} ${a.month} ${a.year} – ${end}`;
  if (a.month !== b.month) return `${a.date} ${a.month} – ${end}`;
  return `${a.date}–${end}`;
}

/** How the prompt speaks of the span: "one day", "one week", "30 days". */
export function spanPhrase({ from, to }: DayRange): string {
  const days = countDays(from, to);
  if (days === 1) return 'one day';
  if (days === 7) return 'one week';
  return `${days} days`;
}

export function exportFileName({ from, to }: DayRange, allTime: boolean): string {
  if (allTime) return `enso_all-time_${from}_to_${to}.md`;
  return from === to ? `enso_${from}.md` : `enso_${from}_to_${to}.md`;
}

/** An AI's tokens, roughly: words × 1.35. Always shown with ≈. */
export function estimateTokens(words: number): number {
  return Math.round(words * 1.35);
}

/** Above this many tokens, a quiet note suggests a shorter range. */
export const MANY_TOKENS = 100_000;
