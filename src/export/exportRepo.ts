/** Reads entries for an export. Deleted entries, fallen leaves included, never leave. */
import { and, asc, between, count, eq, isNull, max, min, sum } from 'drizzle-orm';

import { entries, entryTags, tags } from '@/db/schema';
import type { EnsoDb } from '@/db/types';
import { toMood } from '@/journal/mood';

import type { ExportEntry } from './markdown';
import type { DayRange } from './range';

const inRange = ({ from, to }: DayRange) => and(isNull(entries.deletedAt), between(entries.day, from, to));

/** From the first entry to the last, or null for an empty journal. */
export function journalRange(db: EnsoDb): DayRange | null {
  const row = db.select({ from: min(entries.day), to: max(entries.day) }).from(entries).where(isNull(entries.deletedAt)).get();
  return row?.from && row.to ? { from: row.from, to: row.to } : null;
}

/** E5: what the preview shows, without reading any text. */
export function countRange(db: EnsoDb, range: DayRange): { entries: number; words: number } {
  const row = db.select({ entries: count(), words: sum(entries.wordCount) }).from(entries).where(inRange(range)).get();
  return { entries: row?.entries ?? 0, words: Number(row?.words ?? 0) };
}

/** Everything in the range, oldest day first, each day in the order it was written. */
export function loadForExport(db: EnsoDb, range: DayRange): ExportEntry[] {
  const tagged = db
    .select({ entryId: entryTags.entryId, name: tags.name })
    .from(entryTags)
    .innerJoin(entries, eq(entries.id, entryTags.entryId))
    .innerJoin(tags, eq(tags.id, entryTags.tagId))
    .where(inRange(range))
    .all();
  const tagsOf = new Map<string, string[]>();
  for (const { entryId, name } of tagged) tagsOf.set(entryId, [...(tagsOf.get(entryId) ?? []), name]);

  return db
    .select()
    .from(entries)
    .where(inRange(range))
    .orderBy(asc(entries.day), asc(entries.id))
    .all()
    .map(({ id, day, createdAt, mood, body, wordCount }) => ({
      day,
      createdAt,
      mood: toMood(mood),
      tags: inTextOrder(tagsOf.get(id) ?? [], body),
      body,
      wordCount,
    }));
}

/** Tags in the order the entry mentions them, so an export is always the same. */
function inTextOrder(names: string[], body: string): string[] {
  const text = body.normalize('NFC').toLowerCase();
  const position = (name: string) => {
    const at = text.indexOf(`#${name}`);
    return at === -1 ? Infinity : at;
  };
  return names
    .map((name) => ({ name, at: position(name) }))
    .sort((a, b) => (a.at === b.at ? (a.name < b.name ? -1 : 1) : a.at - b.at))
    .map(({ name }) => name);
}
