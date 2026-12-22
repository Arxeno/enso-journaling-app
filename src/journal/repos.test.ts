import { runMigrations } from '@/db/migrate';
import { entries, entryTags, tags } from '@/db/schema';
import { openTestDatabase, type TestDatabase } from '@/test/nodeSqlite';

import { loadDay, loadTimeline } from './browseRepo';
import {
  daysLeft,
  dropEntry,
  emptyFallenLeaves,
  hasFallenLeaves,
  loadEntry,
  loadFallenLeaves,
  purgeFallenLeaves,
  restoreEntry,
  saveEntry,
} from './entriesRepo';

let t: TestDatabase;
beforeEach(async () => {
  t = openTestDatabase();
  await runMigrations(t.db);
});
afterEach(() => t.dispose());

const add = (id: string, day: string, body = id, time = '08:00:00+07:00') =>
  saveEntry(t.db, { id, day, createdAt: `${day}T${time}`, updatedAt: `${day}T${time}`, body, mood: null }, 'finished');
const ids = () => t.db.select({ id: entries.id }).from(entries).orderBy(entries.id).all().map((r) => r.id);
const at = (iso: string) => Date.parse(iso);

describe('timeline (B1)', () => {
  const shape = (limit: number) => loadTimeline(t.db, limit).map((d) => [d.day, ...d.entries.map((e) => e.id)]);

  it('groups by day, newest first, and leaves out deleted entries', () => {
    add('a', '2026-12-15');
    add('b', '2026-12-18');
    add('c', '2026-12-18');
    add('d', '2026-12-21');
    add('e', '2026-12-22');
    dropEntry(t.db, 'c', '2026-12-22T09:00:00+07:00');
    dropEntry(t.db, 'e', '2026-12-22T09:00:00+07:00');
    expect(shape(10)).toEqual([['2026-12-21', 'd'], ['2026-12-18', 'b'], ['2026-12-15', 'a']]);
  });

  it('loads a limited number of whole days', () => {
    ['a', 'b', 'c'].forEach((id) => add(id, '2026-12-20'));
    add('d', '2026-12-21');
    add('e', '2026-12-19');
    expect(shape(2)).toEqual([['2026-12-21', 'd'], ['2026-12-20', 'c', 'b', 'a']]);
    expect(shape(0)).toEqual([]);
  });

  it('goes by the stored day, not the time stamp (small hours, travel)', () => {
    saveEntry(
      t.db,
      { id: 'late', day: '2026-12-21', createdAt: '2026-12-22T01:30:00+07:00', updatedAt: '2026-12-22T01:30:00+07:00', body: 'late', mood: null },
      'finished',
    );
    expect(shape(5)).toEqual([['2026-12-21', 'late']]);
  });

  it('carries only the opening of a long entry, without splitting a character', () => {
    add('a', '2026-12-21', '🌧️'.repeat(5000));
    const { opening } = loadTimeline(t.db, 1)[0]!.entries[0]!;
    expect(opening).toBe('🌧️'.repeat(200));
  });

  it('is empty for an empty journal', () => {
    expect(loadTimeline(t.db, 10)).toEqual([]);
  });

  it('is quick over ten years of daily writing', () => {
    t.db.transaction((tx) => {
      for (let i = 0; i < 4000; i++) {
        const day = new Date(Date.UTC(2017, 0, 1 + i)).toISOString().slice(0, 10);
        tx.insert(entries).values({ id: String(i).padStart(5, '0'), day, createdAt: day, updatedAt: day, body: 'word '.repeat(300) }).run();
      }
    });
    const started = performance.now();
    expect(loadTimeline(t.db, 60)).toHaveLength(60);
    expect(performance.now() - started).toBeLessThan(100);
  });
});

describe('day view', () => {
  it("lists one day's entries in the order they were written", () => {
    add('b', '2026-12-21');
    add('a', '2026-12-21');
    add('c', '2026-12-22');
    dropEntry(t.db, 'b', '2026-12-22T09:00:00+07:00');
    add('d', '2026-12-21');
    expect(loadDay(t.db, '2026-12-21').map((e) => e.id)).toEqual(['a', 'd']);
    expect(loadDay(t.db, '2020-01-01')).toEqual([]);
  });
});

describe('fallen leaves (B5)', () => {
  it('hides a deleted entry everywhere but here, and restores it exactly', () => {
    add('a', '2026-12-21', 'kept #tag');
    const before = loadEntry(t.db, 'a');
    dropEntry(t.db, 'a', '2026-12-22T09:00:00+07:00');
    expect(loadEntry(t.db, 'a')).toBeNull();
    expect(loadFallenLeaves(t.db)).toMatchObject([{ id: 'a', body: 'kept #tag' }]);
    expect(hasFallenLeaves(t.db)).toBe(true);

    restoreEntry(t.db, 'a');
    expect(loadEntry(t.db, 'a')).toEqual(before);
    expect(t.db.select().from(entryTags).all()).toHaveLength(1);
    expect(hasFallenLeaves(t.db)).toBe(false);
  });

  it('lists the most recently deleted first, comparing real instants', () => {
    ['a', 'b', 'c'].forEach((id) => add(id, '2026-12-01'));
    dropEntry(t.db, 'a', '2026-12-22T09:00:00+07:00'); // 02:00 UTC
    dropEntry(t.db, 'b', '2026-12-22T04:00:00+01:00'); // 03:00 UTC, though it sorts first as text
    dropEntry(t.db, 'c', '2026-12-21T09:00:00+07:00');
    expect(loadFallenLeaves(t.db).map((l) => l.id)).toEqual(['b', 'a', 'c']);
  });

  it('counts down 30 days', () => {
    const leaf = { deletedAt: '2026-12-01T09:00:00+07:00' };
    expect(daysLeft(leaf, at('2026-12-01T09:00:00+07:00'))).toBe(30);
    expect(daysLeft(leaf, at('2026-12-02T09:00:01+07:00'))).toBe(29);
    expect(daysLeft(leaf, at('2026-12-31T08:59:59+07:00'))).toBe(1);
    expect(daysLeft(leaf, at('2026-12-31T09:00:00+07:00'))).toBe(0);
    expect(daysLeft(leaf, at('2027-06-01T00:00:00+07:00'))).toBe(0);
  });

  it('removes a leaf for good after 30 days, with its tags, and nothing else', () => {
    add('live', '2026-01-01', '#shared');
    add('old', '2026-11-01', '#shared #only-old');
    add('young', '2026-11-01', '#young');
    dropEntry(t.db, 'old', '2026-12-01T09:00:00+07:00');
    dropEntry(t.db, 'young', '2026-12-01T09:00:01+07:00');
    purgeFallenLeaves(t.db, at('2026-12-31T09:00:00+07:00'));
    expect(ids()).toEqual(['live', 'young']);
    expect(t.db.select().from(tags).all().map((x) => x.name).sort()).toEqual(['shared', 'young']);
    expect(t.db.select().from(entryTags).all().map((x) => x.entryId).sort()).toEqual(['live', 'young']);
  });

  it('empties only fallen leaves', () => {
    add('live', '2026-01-01', '#a');
    add('x', '2026-01-02', '#b');
    add('y', '2026-01-03', '#a');
    dropEntry(t.db, 'x', '2026-12-22T09:00:00+07:00');
    dropEntry(t.db, 'y', '2026-12-22T09:00:00+07:00');
    emptyFallenLeaves(t.db);
    expect(ids()).toEqual(['live']);
    expect(t.db.select().from(tags).all().map((x) => x.name)).toEqual(['a']);
    emptyFallenLeaves(t.db);
    expect(ids()).toEqual(['live']);
  });
});
