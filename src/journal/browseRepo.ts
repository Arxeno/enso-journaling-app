/** Reads the journal for the timeline and the day view (B1). */
import { and, asc, desc, eq, gte, isNull, sql } from 'drizzle-orm';

import { entries, type EntryRow } from '@/db/schema';
import type { EnsoDb } from '@/db/types';

/** An entry as the timeline shows it: enough of the text for a few lines. */
export interface TimelineEntry {
  id: string;
  createdAt: string;
  mood: number | null;
  opening: string;
}

export interface TimelineDay {
  day: string;
  entries: TimelineEntry[];
}

const OPENING_LENGTH = 400;

/**
 * The `limit` most recent days that have entries, newest first, and newest first
 * within each day. Ids are ordered by time, whatever zone each was written in.
 */
export function loadTimeline(db: EnsoDb, limit: number): TimelineDay[] {
  const oldest = db
    .selectDistinct({ day: entries.day })
    .from(entries)
    .where(isNull(entries.deletedAt))
    .orderBy(desc(entries.day))
    .limit(limit)
    .all()
    .at(-1);
  if (!oldest) return [];

  const rows = db
    .select({
      id: entries.id,
      day: entries.day,
      createdAt: entries.createdAt,
      mood: entries.mood,
      opening: sql<string>`substr(${entries.body}, 1, ${OPENING_LENGTH})`,
    })
    .from(entries)
    .where(and(isNull(entries.deletedAt), gte(entries.day, oldest.day)))
    .orderBy(desc(entries.day), desc(entries.id))
    .all();

  const days: TimelineDay[] = [];
  for (const { day, ...entry } of rows) {
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return days;
}

/** One day's entries in the order they were written. */
export function loadDay(db: EnsoDb, day: string): EntryRow[] {
  return db
    .select()
    .from(entries)
    .where(and(eq(entries.day, day), isNull(entries.deletedAt)))
    .orderBy(asc(entries.id))
    .all();
}
