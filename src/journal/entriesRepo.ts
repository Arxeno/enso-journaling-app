/**
 * Reads and writes journal entries. Every write is one transaction, so an entry,
 * its tags and the note of which entry is still open always change together.
 */
import { and, eq, inArray, isNotNull, isNull, notInArray } from 'drizzle-orm';

import { entries, entryTags, settings, tags, type EntryRow } from '@/db/schema';
import type { EnsoDb } from '@/db/types';

import type { Mood } from './mood';
import { extractTags } from './tags';
import { countWords } from './words';

export type Tx = Parameters<Parameters<EnsoDb['transaction']>[0]>[0];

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

function markOpen(tx: Tx, id: string): void {
  const value = JSON.stringify(id);
  tx.insert(settings)
    .values({ key: OPEN_ENTRY_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run();
}

/** Forgets that `id` was being written. Another entry's mark is left alone. */
function markFinished(tx: Tx, id: string): void {
  tx.delete(settings)
    .where(and(eq(settings.key, OPEN_ENTRY_KEY), eq(settings.value, JSON.stringify(id))))
    .run();
}

/** Makes the entry's tags match its text, and forgets tags nothing uses any more. */
export function syncTags(tx: Tx, entryId: string, body: string): void {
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
    forgetUnusedTags(tx);
  }
}

function forgetUnusedTags(tx: Tx): void {
  tx.delete(tags)
    .where(notInArray(tags.id, tx.select({ id: entryTags.tagId }).from(entryTags)))
    .run();
}

/**
 * What saving means for reopening the app: 'open' may carry on with this entry,
 * 'finished' starts a new one, and 'unchanged' is for editing an earlier entry.
 */
export type OpenState = 'open' | 'finished' | 'unchanged';

/**
 * Creates or updates an entry. `day` and `created_at` are fixed when the entry is
 * first written and never change afterwards.
 */
export function saveEntry(db: EnsoDb, entry: EntryContent, state: OpenState): void {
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
    if (state === 'open') markOpen(tx, entry.id);
    if (state === 'finished') markFinished(tx, entry.id);
  });
}

/** An entry by id, unless it is gone or resting in fallen leaves. */
export function loadEntry(db: EnsoDb, id: string): EntryRow | null {
  return db.select().from(entries).where(and(eq(entries.id, id), isNull(entries.deletedAt))).get() ?? null;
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
  return typeof id === 'string' ? loadEntry(db, id) : null;
}

// ---------------------------------------------------------------------------
// Fallen leaves (B5): deleted entries rest for 30 days, then go for good.

export const LEAF_DAYS = 30;
const DAY_MS = 24 * 60 * 60_000;

/** Moves an entry to fallen leaves with its last saved text and tags intact. */
export function dropEntry(db: EnsoDb, id: string, deletedAt: string): void {
  db.transaction((tx) => {
    tx.update(entries).set({ deletedAt }).where(eq(entries.id, id)).run();
    markFinished(tx, id);
  });
}

/** Puts a fallen entry back on its day, exactly as it was. */
export function restoreEntry(db: EnsoDb, id: string): void {
  db.transaction((tx) => {
    tx.update(entries).set({ deletedAt: null }).where(eq(entries.id, id)).run();
  });
}

export type FallenLeaf = EntryRow & { deletedAt: string };

/** Everything in fallen leaves, most recently deleted first. */
export function loadFallenLeaves(db: EnsoDb): FallenLeaf[] {
  // Compared as instants: the stored times may have different UTC offsets.
  return (db.select().from(entries).where(isNotNull(entries.deletedAt)).all() as FallenLeaf[]).sort(
    (a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt) || (a.id < b.id ? 1 : -1),
  );
}

export function hasFallenLeaves(db: EnsoDb): boolean {
  return db.select({ id: entries.id }).from(entries).where(isNotNull(entries.deletedAt)).limit(1).get() !== undefined;
}

/** Whole days until a leaf is removed for good; 0 means at the next clean-up. */
export function daysLeft(leaf: { deletedAt: string }, nowMs: number): number {
  return Math.max(0, Math.ceil((Date.parse(leaf.deletedAt) + LEAF_DAYS * DAY_MS - nowMs) / DAY_MS));
}

/** Removes leaves that have rested their 30 days. Runs when the app starts. */
export function purgeFallenLeaves(db: EnsoDb, nowMs: number): void {
  const expired = loadFallenLeaves(db).filter((leaf) => daysLeft(leaf, nowMs) === 0);
  if (expired.length === 0) return;
  db.transaction((tx) => {
    for (const { id } of expired) {
      tx.delete(entryTags).where(eq(entryTags.entryId, id)).run();
      tx.delete(entries).where(eq(entries.id, id)).run();
    }
    forgetUnusedTags(tx);
  });
}

/** Removes every fallen leaf now. This cannot be undone; the caller must have asked. */
export function emptyFallenLeaves(db: EnsoDb): void {
  db.transaction((tx) => {
    const fallen = tx.select({ id: entries.id }).from(entries).where(isNotNull(entries.deletedAt));
    tx.delete(entryTags).where(inArray(entryTags.entryId, fallen)).run();
    tx.delete(entries).where(isNotNull(entries.deletedAt)).run();
    forgetUnusedTags(tx);
  });
}
