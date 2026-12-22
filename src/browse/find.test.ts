import { runMigrations } from '@/db/migrate';
import { dropEntry, purgeFallenLeaves, restoreEntry, saveEntry } from '@/journal/entriesRepo';
import { openTestDatabase, type TestDatabase } from '@/test/nodeSqlite';

import { searchEntries, toQuery } from './searchRepo';
import { loadStones, monthsWithStones, stoneFor, yearsBeside } from './stones';

let t: TestDatabase;
beforeEach(async () => {
  t = openTestDatabase();
  await runMigrations(t.db);
});
afterEach(() => t.dispose());

const write = (id: string, day: string, body: string) =>
  saveEntry(t.db, { id, day, createdAt: `${day}T08:00:00+07:00`, updatedAt: `${day}T08:00:00+07:00`, body, mood: null }, 'finished');
const found = (typed: string) => searchEntries(t.db, typed).map((hit) => hit.id);
/** FTS5's own check that the index matches the entries exactly. */
const checkIndex = () => t.raw.exec("INSERT INTO entries_fts(entries_fts, rank) VALUES ('integrity-check', 1)");

describe('search', () => {
  it('finds whole words and beginnings, whatever the case and accents, newest first', () => {
    write('a', '2026-12-01', 'Long WALK by the river');
    write('b', '2026-12-02', 'walking home, café closed');
    write('c', '2026-12-03', 'stayed in');
    expect(found('walk')).toEqual(['b', 'a']);
    expect(found('river walk')).toEqual(['a']); // all of them, any order
    expect(found('cafe')).toEqual(['b']);
    expect(found('alk')).toEqual([]);
  });

  it('finds #tags by their name', () => {
    write('a', '2026-12-01', 'slow day #work');
    expect(found('#work')).toEqual(['a']);
  });

  it.each(['"', '*', 'AND', 'NOT x', 'a OR', 'body:x', '(', "it's", '-', '""*', 'NEAR(a b)', '\u0000'])('takes %j as words, never as a command', (typed) => {
    write('a', '2026-12-01', 'x');
    expect(() => searchEntries(t.db, typed)).not.toThrow();
  });

  it('has nothing to look for without a word', () => {
    expect(toQuery(' #!  ')).toBeNull();
    expect(found('')).toEqual([]);
  });

  it('follows every edit, fall, return and removal', () => {
    write('a', '2026-12-01', 'rain all day');
    write('a', '2026-12-01', 'sun all day');
    expect([found('rain'), found('sun')]).toEqual([[], ['a']]);
    dropEntry(t.db, 'a', '2026-12-02T08:00:00+07:00');
    expect(found('sun')).toEqual([]);
    restoreEntry(t.db, 'a');
    expect(found('sun')).toEqual(['a']);
    checkIndex();
    dropEntry(t.db, 'a', '2026-12-02T08:00:00+07:00');
    purgeFallenLeaves(t.db, Date.parse('2027-06-01T00:00:00Z'));
    write('b', '2026-12-03', 'cloud');
    expect([found('sun'), found('cloud')]).toEqual([[], ['b']]);
    checkIndex();
  });

  it('shows the words around, without Markdown, and marks what was found', () => {
    write('a', '2026-12-01', `${'before '.repeat(60)}\n\n## A **slow walk**\n\n- home`);
    const { excerpt } = searchEntries(t.db, 'walk')[0]!;
    expect(excerpt.filter((part) => part.found)).toEqual([{ text: 'walk', found: true }]);
    const text = excerpt.map((part) => part.text).join('');
    expect(text).toContain('slow walk');
    expect(text).not.toMatch(/[*#\u0002\u0003\n]/);
    expect(text.length).toBeLessThan(250);
  });

  it('stays quick with a thousand long entries', () => {
    const body = 'slow morning, long walk, no screen until noon. '.repeat(100);
    t.db.transaction(() => {
      for (let i = 0; i < 1000; i++) {
        t.raw.prepare('INSERT INTO entries (id, day, created_at, updated_at, body) VALUES (?, ?, ?, ?, ?)').run(`e${i}`, '2026-12-01', 'x', 'x', body);
      }
    });
    const start = performance.now();
    expect(found('noon walk')).toHaveLength(100);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

it('search is filled with what was written before it existed', () => {
  const old = openTestDatabase();
  try {
    // The database as version 1.0.0 (milestone 7) left it.
    old.raw.exec('CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)');
    const bundle = jest.requireActual<typeof import('../../drizzle/migrations')>('../../drizzle/migrations').default;
    for (const name of ['m0000', 'm0001']) bundle.migrations[name]!.split('--> statement-breakpoint').forEach((sql) => old.raw.exec(sql));
    old.raw.prepare('INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)').run('', bundle.journal.entries[1]!.when);
    old.raw.exec("INSERT INTO entries (id, day, created_at, updated_at, body) VALUES ('a', '2026-12-01', 'x', 'x', 'an older walk')");
    return runMigrations(old.db).then(() => {
      expect(searchEntries(old.db, 'walk').map((hit) => hit.id)).toEqual(['a']);
      old.dispose();
    });
  } catch (e) {
    old.dispose();
    throw e;
  }
});

describe('stones', () => {
  it('adds up each day of the year and leaves out fallen leaves', () => {
    write('a', '2026-01-01', 'one two');
    write('b', '2026-01-01', 'three');
    write('c', '2026-12-31', 'four');
    write('d', '2025-12-31', 'last year');
    write('e', '2026-05-05', 'fallen');
    dropEntry(t.db, 'e', '2026-05-06T08:00:00+07:00');
    expect([...loadStones(t.db, 2026)]).toEqual([
      ['2026-01-01', 3],
      ['2026-12-31', 1],
    ]);
  });

  it('knows the nearest other years with writing', () => {
    write('a', '2021-06-01', 'x');
    write('b', '2024-06-01', 'x');
    write('c', '2026-06-01', 'x');
    expect(yearsBeside(t.db, 2024)).toEqual({ before: 2021, after: 2026 });
    expect(yearsBeside(t.db, 2026)).toEqual({ before: 2024, after: null });
  });

  it('keeps empty months between written ones as sand', () => {
    const stones = new Map([
      ['2026-09-10', 1],
      ['2026-12-01', 1],
    ]);
    expect(monthsWithStones(stones)).toEqual(['2026-12', '2026-11', '2026-10', '2026-09']);
    expect(monthsWithStones(new Map())).toEqual([]);
  });

  it('a stone grows with its words, within its place in the sand, and never changes shape', () => {
    const widths = [0, 10, 100, 800, 50_000].map((words) => stoneFor('2026-12-22', words).width);
    expect(widths[0]).toBe(8);
    expect(widths[1]!).toBeLessThan(widths[2]!);
    expect(widths[3]).toBe(30);
    expect(widths[4]).toBe(30);
    expect(stoneFor('2026-12-22', 50)).toEqual(stoneFor('2026-12-22', 50));
  });
});
