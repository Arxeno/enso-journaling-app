/** B2: a year of stones. */
import { and, asc, gt, isNull, lt, sql } from 'drizzle-orm';

import { entries } from '@/db/schema';
import type { EnsoDb } from '@/db/types';
import { monthOf, shiftMonth, type Month } from '@/journal/calendar';

/** Each day of the year that has writing, with how many words. */
export function loadStones(db: EnsoDb, year: number): Map<string, number> {
  const rows = db
    .select({ day: entries.day, words: sql<number>`sum(${entries.wordCount})` })
    .from(entries)
    .where(and(isNull(entries.deletedAt), gt(entries.day, `${year}-`), lt(entries.day, `${year + 1}-`)))
    .groupBy(entries.day)
    .orderBy(asc(entries.day))
    .all();
  return new Map(rows.map(({ day, words }) => [day, words]));
}

/** The nearest years before and after this one that have writing. */
export function yearsBeside(db: EnsoDb, year: number): { before: number | null; after: number | null } {
  const row = db
    .select({
      before: sql<string | null>`max(CASE WHEN ${entries.day} < ${`${year}-`} THEN ${entries.day} END)`,
      after: sql<string | null>`min(CASE WHEN ${entries.day} > ${`${year + 1}-`} THEN ${entries.day} END)`,
    })
    .from(entries)
    .where(isNull(entries.deletedAt))
    .get();
  const yearOf = (day: string | null | undefined) => (day ? Number(day.slice(0, 4)) : null);
  return { before: yearOf(row?.before), after: yearOf(row?.after) };
}

/** From the latest month with writing back to the first; those between stay, as empty sand. */
export function monthsWithStones(stones: ReadonlyMap<string, number>): Month[] {
  const days = [...stones.keys()];
  if (days.length === 0) return [];
  const first = monthOf(days[0]!);
  const months: Month[] = [];
  for (let month = monthOf(days.at(-1)!); month >= first; month = shiftMonth(month, -1)) months.push(month);
  return months;
}

const SMALLEST = 8;
const LARGEST = 30;
const WORDS_FOR_LARGEST = 800;

export interface Stone {
  width: number;
  height: number;
  /** Degrees. */
  turn: number;
}

/** Area follows the words, so twice as much writing looks like twice the stone. */
export function stoneFor(day: string, words: number): Stone {
  const size = SMALLEST + (LARGEST - SMALLEST) * Math.sqrt(Math.min(words, WORDS_FOR_LARGEST) / WORDS_FOR_LARGEST);
  // No two alike, but always the same for the same day.
  const grain = [...day].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7);
  return { width: size, height: size * (0.76 + (grain % 5) * 0.05), turn: (grain % 60) - 30 };
}
