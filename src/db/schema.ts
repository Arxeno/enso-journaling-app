/**
 * The PRD's data model ("Recommended tech stack and data model"), as Drizzle tables.
 *
 * `day` is stored apart from `created_at` on purpose: the day-boundary setting
 * and time-zone travel must never move an entry to another date in an export.
 *
 * The FTS5 table `entries_fts` is created by a hand-written migration
 * (drizzle/0001_entries_fts.sql) because Drizzle cannot describe virtual tables.
 * It is not kept in sync yet; search (B3, v1.1) adds the triggers and a rebuild.
 */
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const entries = sqliteTable(
  'entries',
  {
    /** UUID v7, sortable by time. */
    id: text('id').primaryKey(),
    /** 'YYYY-MM-DD' after the day-boundary rule. */
    day: text('day').notNull(),
    /** ISO 8601 with offset, e.g. 2026-12-15T07:12:03+07:00. */
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    /** Light Markdown, exactly as typed. */
    body: text('body').notNull(),
    /** 1 storm … 5 clear, null if unset. */
    mood: integer('mood'),
    wordCount: integer('word_count').notNull().default(0),
    /** Set when moved to fallen leaves. */
    deletedAt: text('deleted_at'),
  },
  (t) => [index('entries_day').on(t.day)],
);

export const tags = sqliteTable('tags', {
  id: integer('id').primaryKey(),
  name: text('name').notNull().unique(),
});

export const entryTags = sqliteTable(
  'entry_tags',
  {
    entryId: text('entry_id')
      .notNull()
      .references(() => entries.id),
    tagId: integer('tag_id')
      .notNull()
      .references(() => tags.id),
  },
  (t) => [primaryKey({ columns: [t.entryId, t.tagId] })],
);

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export type EntryRow = typeof entries.$inferSelect;
export type NewEntryRow = typeof entries.$inferInsert;
export type TagRow = typeof tags.$inferSelect;
