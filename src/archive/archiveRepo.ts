/**
 * Between the journal and an archive. Bringing one back only ever adds: entries are
 * matched by id, the later edit wins, and nothing on this phone is removed.
 */
import { eq } from 'drizzle-orm';

import { entries, settings as settingsTable, type EntryRow } from '@/db/schema';
import type { EnsoDb } from '@/db/types';
import { daysLeft, syncTags } from '@/journal/entriesRepo';
import { toMood } from '@/journal/mood';
import { toIsoWithOffset, type Moment } from '@/journal/time';
import { countWords } from '@/journal/words';
import type { SettingKey, Settings } from '@/settings/definitions';
import { loadSettings } from '@/settings/repo';

import { ARCHIVED_SETTINGS, type ArchiveContents, type ArchivedEntry } from './contents';

export function loadForArchive(db: EnsoDb, now: Moment): ArchiveContents {
  const chosen = chosenSettings(db);
  const settings = loadSettings(db);
  return {
    madeAt: toIsoWithOffset(now),
    entries: db
      .select()
      .from(entries)
      .orderBy(entries.id)
      .all()
      .map(({ id, day, createdAt, updatedAt, body, mood, deletedAt }) => ({ id, day, createdAt, updatedAt, body, mood: toMood(mood), deletedAt })),
    // Only what the owner chose, so defaults don't get in the way on another phone.
    settings: Object.fromEntries(ARCHIVED_SETTINGS.filter((key) => chosen.has(key)).map((key) => [key, settings[key]])),
  };
}

export interface RestoreCounts {
  /** Entries this phone doesn't have. */
  added: number;
  /** Entries whose version in the archive is the later one. */
  updated: number;
  /** Entries that stay as they are here. */
  kept: number;
}

/** What bringing the archive back would do, without doing it. */
export function planRestore(db: EnsoDb, archived: readonly ArchivedEntry[]): RestoreCounts {
  const here = new Map(db.select().from(entries).all().map((row) => [row.id, row]));
  const counts: RestoreCounts = { added: 0, updated: 0, kept: 0 };
  for (const entry of archived) {
    const row = here.get(entry.id);
    if (!row) counts.added += 1;
    else if (merge(row, entry)) counts.updated += 1;
    else counts.kept += 1;
  }
  return counts;
}

/** All of it or, if anything fails, none of it. */
export function restoreEntries(db: EnsoDb, archived: readonly ArchivedEntry[], now: Moment): void {
  db.transaction((tx) => {
    for (const entry of archived) {
      const row = tx.select().from(entries).where(eq(entries.id, entry.id)).get();
      const change = row ? merge(row, entry) : null;
      if (!row) {
        // A leaf whose 30 days are over would be swept away unseen, so they start again.
        const overdue = entry.deletedAt !== null && daysLeft({ deletedAt: entry.deletedAt }, now.ms) === 0;
        tx.insert(entries)
          .values({ ...entry, wordCount: countWords(entry.body), deletedAt: overdue ? toIsoWithOffset(now) : entry.deletedAt })
          .run();
      } else if (change) {
        tx.update(entries).set({ ...change, wordCount: countWords(change.body) }).where(eq(entries.id, entry.id)).run();
      } else {
        continue;
      }
      syncTags(tx, entry.id, entry.body);
    }
  });
}

/** Settings from the archive that nobody has chosen on this phone. */
export function settingsToRestore(db: EnsoDb, archived: Partial<Settings>): Partial<Settings> {
  const chosen = chosenSettings(db);
  return Object.fromEntries(Object.entries(archived).filter(([key]) => !chosen.has(key as SettingKey)));
}

function chosenSettings(db: EnsoDb): Set<string> {
  return new Set(db.select({ key: settingsTable.key }).from(settingsTable).all().map((row) => row.key));
}

/** The change to make to an entry this phone already has, or null to leave it alone. */
function merge(row: EntryRow, entry: ArchivedEntry): Pick<EntryRow, 'body' | 'mood' | 'updatedAt' | 'deletedAt'> | null {
  if (Date.parse(entry.updatedAt) <= Date.parse(row.updatedAt)) return null;
  // Edited after it fell here means it was picked up again; it returns to its day.
  // The other way round, an entry still in the journal here never falls.
  const stillFallen = row.deletedAt !== null && Date.parse(entry.updatedAt) <= Date.parse(row.deletedAt);
  return { body: entry.body, mood: entry.mood, updatedAt: entry.updatedAt, deletedAt: stillFallen ? row.deletedAt : null };
}
