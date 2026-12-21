import { eq } from 'drizzle-orm';

import { openTestDatabase, type TestDatabase } from '@/test/nodeSqlite';

import { runMigrations } from './migrate';
import { entries, entryTags, settings, tags } from './schema';

let t: TestDatabase;

beforeEach(async () => {
  t = openTestDatabase();
  await runMigrations(t.db);
});

afterEach(() => t.dispose());

type ColumnInfo = { name: string; type: string; notnull: number; dflt_value: string | null; pk: number };

function columns(table: string): ColumnInfo[] {
  return t.raw.prepare(`PRAGMA table_info(${table})`).all() as unknown as ColumnInfo[];
}

describe('connection', () => {
  it('runs in WAL mode with full sync and foreign keys on', () => {
    expect(t.raw.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' });
    expect(t.raw.prepare('PRAGMA synchronous').get()).toEqual({ synchronous: 2 });
    expect(t.raw.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 });
  });
});

describe('migrations', () => {
  it('create every table in the PRD schema', () => {
    const names = (t.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[])
      .map((r) => r.name)
      .filter((n) => !n.startsWith('entries_fts_') && n !== '__drizzle_migrations');
    expect(names).toEqual(['entries', 'entries_fts', 'entry_tags', 'settings', 'tags']);
  });

  it('entries has exactly the PRD columns, with day stored apart from created_at', () => {
    expect(columns('entries').map(({ name, type, notnull, dflt_value, pk }) => [name, type, notnull, dflt_value, pk])).toEqual([
      ['id', 'TEXT', 1, null, 1],
      ['day', 'TEXT', 1, null, 0],
      ['created_at', 'TEXT', 1, null, 0],
      ['updated_at', 'TEXT', 1, null, 0],
      ['body', 'TEXT', 1, null, 0],
      ['mood', 'INTEGER', 0, null, 0],
      ['word_count', 'INTEGER', 1, '0', 0],
      ['deleted_at', 'TEXT', 0, null, 0],
    ]);
  });

  it('indexes entries by day', () => {
    const idx = t.raw.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'entries_day'").get() as { sql: string };
    expect(idx.sql).toMatch(/ON `entries` \(`day`\)/);
  });

  it('are safe to run again on every launch', async () => {
    await runMigrations(t.db);
    const applied = t.raw.prepare('SELECT count(*) AS n FROM __drizzle_migrations').get() as { n: number };
    expect(applied.n).toBe(2);
  });

  it('create a working FTS5 index over entries', () => {
    t.db.insert(entries).values({ id: 'e1', day: '2026-12-21', createdAt: 'x', updatedAt: 'x', body: 'slow morning, long walk' }).run();
    t.raw.exec("INSERT INTO entries_fts(entries_fts) VALUES('rebuild')");
    const hit = t.raw.prepare("SELECT rowid FROM entries_fts WHERE entries_fts MATCH 'walk'").all();
    expect(hit).toHaveLength(1);
  });
});

describe('schema through Drizzle', () => {
  it('round-trips an entry, its tags and a setting in one transaction', () => {
    t.db.transaction((tx) => {
      tx.insert(entries)
        .values({
          id: '019b4000-0000-7000-8000-000000000001',
          day: '2026-12-15',
          createdAt: '2026-12-15T07:12:00+07:00',
          updatedAt: '2026-12-15T07:12:00+07:00',
          body: 'Woke before the alarm.',
          mood: 4,
          wordCount: 4,
        })
        .run();
      const tag = tx.insert(tags).values({ name: 'sleep' }).returning().get();
      tx.insert(entryTags).values({ entryId: '019b4000-0000-7000-8000-000000000001', tagId: tag.id }).run();
      tx.insert(settings).values({ key: 'theme', value: '"sumi"' }).run();
    });

    const row = t.db.select().from(entries).where(eq(entries.day, '2026-12-15')).get();
    expect(row).toMatchObject({ mood: 4, wordCount: 4, deletedAt: null, body: 'Woke before the alarm.' });
    expect(t.db.select().from(entryTags).all()).toHaveLength(1);
    expect(t.db.select().from(settings).all()).toEqual([{ key: 'theme', value: '"sumi"' }]);
  });

  it('rolls the whole transaction back when any write fails', () => {
    expect(() =>
      t.db.transaction((tx) => {
        tx.insert(entries).values({ id: 'a', day: '2026-12-21', createdAt: 'x', updatedAt: 'x', body: 'kept?' }).run();
        // Foreign key violation: no such tag.
        tx.insert(entryTags).values({ entryId: 'a', tagId: 999 }).run();
      }),
    ).toThrow();
    expect(t.db.select().from(entries).all()).toHaveLength(0);
  });

  it('keeps tag names unique', () => {
    t.db.insert(tags).values({ name: 'work' }).run();
    expect(() => t.db.insert(tags).values({ name: 'work' }).run()).toThrow();
  });
});
