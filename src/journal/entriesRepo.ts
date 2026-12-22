/**
 * Reads and writes journal entries. Every write is one transaction, so an entry,
 * its tags and the note of which entry is still open always change together.
 */
import { and, eq, inArray, notExists } from 'drizzle-orm';

import { entries, entryTags, settings, tags, type EntryRow } from '@/db/schema';
import type { EnsoDb } from '@/db/types';

import type { Mood } from './mood';
import { extractTags } from './tags';
import { countWords } from './words';

type Tx = Parameters<Parameters<EnsoDb['transaction']>[0]>[0];

export interface EntryContent {
  id: string;
  day: string;
  createdAt: string;
  updatedAt: string;
  /** Exactly as typed. */
  body: string;
  mood: Mood | null;
}

/**
 * Which entry is still being written, kept in the settings table so that "done"
 * survives the app being closed. It is app state, not a setting: parseSettings
 * ignores it.
 */
const OPEN_ENTRY_KEY = 'state.openEntryId';

function setOpenEntry(tx: Tx, id: string | null): void {
  if (id === null) {
    tx.delete(settings).where(eq(settings.key, OPEN_ENTRY_KEY)).run();
    return;
  }
  const value = JSON.stringify(id);
  tx.insert(settings)
    .values({ key: OPEN_ENTRY_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run();
}

/** Makes the entry's tags match its text, and forgets tags nothing uses any more. */
function syncTags(tx: Tx, entryId: string, body: string): void {
  const wanted = extractTags(body);
  const current = tx
    .select({ id: tags.id, name: tags.name })
    .from(entryTags)
    .innerJoin(tags, eq(tags.id, entryTags.tagId))
    .where(eq(entryTags.entryId, entryId))
    .all();

  const added = wanted.filter((name) => !current.some((tag) => tag.name === name));
  for (const name of added) {
    tx.insert(tags).values({ name }).onConflictDoNothing().run();
    const tag = tx.select({ id: tags.id }).from(tags).where(eq(tags.name, name)).get();
    tx.insert(entryTags).values({ entryId, tagId: tag!.id }).run();
  }

  const removed = current.filter((tag) => !wanted.includes(tag.name)).map((tag) => tag.id);
  if (removed.length > 0) {
    tx.delete(entryTags)
      .where(and(eq(entryTags.entryId, entryId), inArray(entryTags.tagId, removed)))
      .run();
    // Autosave can catch a half-typed tag ("#wo" on the way to "#work").
    tx.delete(tags)
      .where(and(inArray(tags.id, removed), notExists(tx.select().from(entryTags).where(eq(entryTags.tagId, tags.id)))))
      .run();
  }
}

/**
 * Creates or updates an entry. `day` and `created_at` are fixed when the entry is
 * first written and never change afterwards. `keepOpen` says whether reopening the
 * app may carry on with this entry; "done" passes false.
 */
export function saveEntry(db: EnsoDb, entry: EntryContent, { keepOpen }: { keepOpen: boolean }): void {
  const changing = {
    updatedAt: entry.updatedAt,
    body: entry.body,
    mood: entry.mood,
    wordCount: countWords(entry.body),
    deletedAt: null,
  };
  db.transaction((tx) => {
    tx.insert(entries)
      .values({ id: entry.id, day: entry.day, createdAt: entry.createdAt, ...changing })
      .onConflictDoUpdate({ target: entries.id, set: changing })
      .run();
    syncTags(tx, entry.id, entry.body);
    setOpenEntry(tx, keepOpen ? entry.id : null);
  });
}

/**
 * Moves an entry to fallen leaves (B5) with its last saved text intact, so
 * clearing a page by accident can be undone.
 */
export function dropEntry(db: EnsoDb, id: string, deletedAt: string): void {
  db.transaction((tx) => {
    tx.update(entries).set({ deletedAt }).where(eq(entries.id, id)).run();
    setOpenEntry(tx, null);
  });
}

/** The entry that was being written when the app was last used, if it wasn't finished. */
export function loadOpenEntry(db: EnsoDb): EntryRow | null {
  const state = db.select().from(settings).where(eq(settings.key, OPEN_ENTRY_KEY)).get();
  if (!state) return null;
  let id: unknown;
  try {
    id = JSON.parse(state.value);
  } catch {
    return null;
  }
  if (typeof id !== 'string') return null;
  const entry = db.select().from(entries).where(eq(entries.id, id)).get();
  return entry && entry.deletedAt === null ? entry : null;
}
