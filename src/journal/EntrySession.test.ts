import { DatabaseSync } from 'node:sqlite';

import { runMigrations } from '@/db/migrate';
import { entries, entryTags, settings, tags } from '@/db/schema';
import { loadSettings } from '@/settings/repo';
import { DEFAULT_SETTINGS } from '@/settings/definitions';
import { openTestDatabase, type TestDatabase } from '@/test/nodeSqlite';

import { loadEntry, restoreEntry, saveEntry } from './entriesRepo';
import { EntrySession, RETRY_SAVE_MS, SAVE_AFTER_MS, SAVE_AT_LEAST_EVERY_MS } from './EntrySession';
import type { Moment } from './time';

let t: TestDatabase;
let now: Moment;
let ids: number;

const rows = () => t.db.select().from(entries).orderBy(entries.id).all();
const setClock = (iso: string) => {
  now = { ms: Date.parse(iso), offsetMinutes: 420 };
};
/** Lets time pass for both the clock and the timers. */
const wait = (ms: number) => {
  now = { ...now, ms: now.ms + ms };
  jest.advanceTimersByTime(ms);
};
/** Opening the app: a new process with nothing in memory but the database. */
const openApp = (dayStartHour = 0) =>
  new EntrySession({ db: t.db, clock: () => now, newId: () => `entry-${++ids}`, dayStartHour });
/** The process dies: no lifecycle events, and pending timers never fire. */
const kill = () => jest.clearAllTimers();
const breakDisk = () =>
  t.raw.exec("CREATE TRIGGER broken BEFORE INSERT ON entries BEGIN SELECT RAISE(ABORT, 'disk full'); END");
const repairDisk = () => t.raw.exec('DROP TRIGGER broken');

beforeEach(async () => {
  t = openTestDatabase();
  await runMigrations(t.db);
  ids = 0;
  setClock('2026-12-21T21:00:00+07:00');
  jest.useFakeTimers();
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  t.dispose();
});

describe('autosave (W2)', () => {
  it('saves 500 ms after the last change, with the text exactly as typed', () => {
    const s = openApp();
    s.setBody('Slow ');
    wait(SAVE_AFTER_MS - 1);
    s.setBody('Slow morning.  \n\n- *walk*\n');
    wait(SAVE_AFTER_MS - 1);
    expect(rows()).toHaveLength(0);
    wait(1);
    expect(rows()).toEqual([
      {
        id: 'entry-1',
        day: '2026-12-21',
        createdAt: '2026-12-21T21:00:00+07:00',
        updatedAt: '2026-12-21T21:00:00+07:00',
        body: 'Slow morning.  \n\n- *walk*\n',
        mood: null,
        wordCount: 3,
        deletedAt: null,
      },
    ]);
  });

  it('is on disk for another connection to read, not just in this one', () => {
    const s = openApp();
    s.setBody('still here');
    wait(SAVE_AFTER_MS);
    const other = new DatabaseSync(t.path, { readOnly: true });
    expect(other.prepare('SELECT body FROM entries').all()).toEqual([{ body: 'still here' }]);
    other.close();
  });

  it('does not wait for a pause during long unbroken typing', () => {
    const s = openApp();
    let text = '';
    for (let typed = 0; typed < SAVE_AT_LEAST_EVERY_MS; typed += 200) {
      text += 'a';
      s.setBody(text);
      wait(200);
    }
    expect(rows()).toHaveLength(1);
    expect(rows()[0]!.body.length).toBeGreaterThan(20);
  });

  it('saves at once when the app leaves the foreground', () => {
    const s = openApp();
    s.setBody('half a thou');
    s.pause();
    expect(rows()[0]!.body).toBe('half a thou');
  });

  it('saves changes that arrive after leaving without waiting for a timer', () => {
    const s = openApp();
    s.setBody('half a thou');
    s.pause();
    s.setBody('half a thought'); // the keyboard commits its last word late
    expect(rows()[0]!.body).toBe('half a thought');
  });

  it('keeps created_at and day while updated_at moves', () => {
    const s = openApp();
    s.setBody('one');
    wait(SAVE_AFTER_MS);
    wait(10 * 60_000);
    s.setBody('one two');
    wait(SAVE_AFTER_MS);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({
      day: '2026-12-21',
      createdAt: '2026-12-21T21:00:00+07:00',
      updatedAt: '2026-12-21T21:10:00+07:00',
      wordCount: 2,
    });
  });
});

describe('when saving fails', () => {
  it('keeps the text on the page, says so, and saves once it can', () => {
    const s = openApp();
    breakDisk();
    s.setBody('precious');
    wait(SAVE_AFTER_MS);
    expect(s.getSnapshot().saveFailed).toBe(true);
    expect(s.getBody()).toBe('precious');

    wait(RETRY_SAVE_MS);
    expect(s.getSnapshot().saveFailed).toBe(true);
    repairDisk();
    wait(RETRY_SAVE_MS);
    expect(s.getSnapshot().saveFailed).toBe(false);
    expect(rows()[0]!.body).toBe('precious');
  });

  it('writes nothing at all rather than half an entry', () => {
    const s = openApp();
    s.setBody('before #one');
    wait(SAVE_AFTER_MS);
    t.raw.exec("CREATE TRIGGER broken_tags BEFORE INSERT ON entry_tags BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    s.setBody('after #two');
    expect(s.flush()).toBe(false);
    expect(rows()[0]!.body).toBe('before #one');
    expect(t.db.select().from(tags).all().map((x) => x.name)).toEqual(['one']);
  });

  it('does not let done, reopening or time discard unsaved text', () => {
    const s = openApp();
    breakDisk();
    s.setBody('precious');
    expect(s.done()).toBe(false);
    s.turnPage();
    s.pause();
    setClock('2026-12-22T09:00:00+07:00');
    s.resume();
    expect(s.getBody()).toBe('precious');
    expect(s.getSnapshot()).toMatchObject({ page: 0, hasContent: true, saveFailed: true });

    repairDisk();
    s.resume();
    expect(rows()[0]).toMatchObject({ body: 'precious', day: '2026-12-21' });
    expect(s.getSnapshot()).toMatchObject({ page: 1, day: '2026-12-22', hasContent: false });
  });

  it('keeps the page if a late change after done cannot be saved', () => {
    const s = openApp();
    s.setBody('almos');
    expect(s.done()).toBe(true);
    breakDisk();
    s.setBody('almost');
    s.turnPage();
    expect(s.getBody()).toBe('almost');
    repairDisk();
    wait(RETRY_SAVE_MS);
    expect(rows()[0]!.body).toBe('almost');
  });
});

describe('several entries a day (W3)', () => {
  it('done ends the entry and the next writing starts another, with its own time', () => {
    const s = openApp();
    s.setBody('morning');
    expect(s.done()).toBe(true);
    expect(s.getBody()).toBe('morning'); // still there while the page fades
    s.turnPage();
    expect(s.getSnapshot()).toMatchObject({ page: 1, startedAt: null, hasContent: false, afterDone: true });

    wait(60_000);
    s.setBody('evening');
    wait(SAVE_AFTER_MS);
    expect(rows().map((r) => [r.body, r.createdAt])).toEqual([
      ['morning', '2026-12-21T21:00:00+07:00'],
      ['evening', '2026-12-21T21:01:00+07:00'],
    ]);
  });

  it('dates an entry from its first keystroke, not from when the page opened', () => {
    setClock('2026-12-21T23:50:00+07:00');
    const s = openApp();
    setClock('2026-12-22T00:05:00+07:00');
    s.setBody('after midnight');
    expect(s.getSnapshot()).toMatchObject({ day: '2026-12-22', startedAt: '2026-12-22T00:05:00+07:00' });
  });

  it('does not move an entry begun before midnight that is still being written after it', () => {
    setClock('2026-12-21T23:59:00+07:00');
    const s = openApp();
    s.setBody('late');
    wait(5 * 60_000);
    s.setBody('late and later');
    wait(SAVE_AFTER_MS);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ day: '2026-12-21', body: 'late and later' });
  });
});

describe('leaving and reopening', () => {
  it('carries on with the same entry within 30 minutes, even if the app was killed', () => {
    const s = openApp();
    s.setBody('first line');
    s.setMood(4);
    kill();
    wait(29 * 60_000);

    const again = openApp();
    expect(again.getBody()).toBe('first line');
    expect(again.getSnapshot()).toMatchObject({ mood: 4, startedAt: '2026-12-21T21:00:00+07:00', hasContent: true });
    again.setBody('first line\nsecond line');
    wait(SAVE_AFTER_MS);
    expect(rows()).toHaveLength(1);
  });

  it.each(['killed', 'in the background'])('starts a new entry after 30 minutes (%s)', (how) => {
    let s = openApp();
    s.setBody('earlier');
    s.pause();
    setClock('2026-12-21T21:31:00+07:00');
    if (how === 'killed') s = openApp();
    else s.resume();
    expect(s.getBody()).toBe('');
    s.setBody('later');
    s.flush();
    expect(rows().map((r) => r.body)).toEqual(['earlier', 'later']);
  });

  it('starts a new entry across the day boundary, and respects a later one', () => {
    setClock('2026-12-21T23:55:00+07:00');
    const midnight = openApp();
    midnight.setBody('before');
    midnight.pause();
    setClock('2026-12-22T00:05:00+07:00');
    expect(openApp(0).getSnapshot()).toMatchObject({ day: '2026-12-22', hasContent: false });
    expect(openApp(3).getSnapshot()).toMatchObject({ day: '2026-12-21', hasContent: true });
  });

  it('does not reopen an entry finished with done, even if the app dies at once', () => {
    const s = openApp();
    s.setBody('finished');
    s.done();
    kill();
    expect(openApp().getSnapshot()).toMatchObject({ hasContent: false, startedAt: null });
    expect(rows()[0]!.body).toBe('finished');
  });

  it('turns the page if the app was left while a finished one was fading', () => {
    const s = openApp();
    s.setBody('finished');
    s.done();
    s.pause();
    s.resume();
    expect(s.getSnapshot()).toMatchObject({ page: 1, hasContent: false, afterDone: false });
    s.turnPage(); // the fade's timer fires late
    expect(s.getSnapshot().page).toBe(1);
  });

  it('moves an untouched page to the new day', () => {
    const s = openApp();
    s.pause();
    setClock('2026-12-22T07:00:00+07:00');
    s.resume();
    expect(s.getSnapshot()).toMatchObject({ day: '2026-12-22', page: 0 });
  });
});

describe('blank pages', () => {
  it('are never saved', () => {
    const s = openApp();
    s.setBody('  \n ');
    wait(SAVE_AT_LEAST_EVERY_MS);
    s.pause();
    expect(s.done()).toBe(false);
    expect(rows()).toHaveLength(0);
  });

  it('a mood on its own is kept', () => {
    const s = openApp();
    s.setMood(2);
    expect(rows()[0]).toMatchObject({ mood: 2, body: '', wordCount: 0 });
  });

  it('clearing an entry sends its last text to fallen leaves; writing again brings it back', () => {
    const s = openApp();
    s.setBody('a long page');
    wait(SAVE_AFTER_MS);
    s.setBody('');
    wait(SAVE_AFTER_MS);
    expect(rows()[0]).toMatchObject({ body: 'a long page', deletedAt: '2026-12-21T21:00:00+07:00' });
    expect(openApp().getSnapshot().hasContent).toBe(false);

    s.setBody('again');
    wait(SAVE_AFTER_MS);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ body: 'again', deletedAt: null });
  });
});

describe('mood (M1)', () => {
  it('saves at once, changes and can be unset', () => {
    const s = openApp();
    s.setBody('text');
    s.setMood(5);
    expect(rows()[0]!.mood).toBe(5);
    s.setMood(1);
    expect(rows()[0]!.mood).toBe(1);
    s.setMood(null);
    expect(rows()[0]).toMatchObject({ mood: null, body: 'text' });
  });
});

describe('tags', () => {
  const linked = () =>
    t.db.select().from(entryTags).all().map((x) => x.entryId + ':' + t.db.select().from(tags).all().find((g) => g.id === x.tagId)!.name);

  it('follow the text, share names between entries and leave no half-typed ones behind', () => {
    const s = openApp();
    s.setBody('#wo');
    wait(SAVE_AFTER_MS);
    s.setBody('#work #sleep');
    s.done();
    s.turnPage();
    s.setBody('#Work again');
    s.flush();
    expect(t.db.select().from(tags).all().map((x) => x.name).sort()).toEqual(['sleep', 'work']);
    expect(linked().sort()).toEqual(['entry-1:sleep', 'entry-1:work', 'entry-2:work']);

    s.setBody('no tag');
    s.flush();
    expect(linked().sort()).toEqual(['entry-1:sleep', 'entry-1:work']);
    expect(rows()[0]!.body).toBe('#work #sleep');
  });
});

describe('editing an earlier entry', () => {
  const edit = (id: string) =>
    new EntrySession({ db: t.db, clock: () => now, newId: () => 'never', dayStartHour: 0, editing: loadEntry(t.db, id)! });
  const writeEarlier = () => {
    const s = openApp();
    s.setBody('old words #tag');
    s.done();
    setClock('2027-03-04T10:00:00+07:00');
  };

  it('keeps its day and time however long ago it was, and updates the rest', () => {
    writeEarlier();
    const e = edit('entry-1');
    expect(e.getSnapshot()).toMatchObject({ day: '2026-12-21', startedAt: '2026-12-21T21:00:00+07:00' });
    e.setBody('new words');
    e.setMood(3);
    expect(rows()).toMatchObject([
      { id: 'entry-1', day: '2026-12-21', createdAt: '2026-12-21T21:00:00+07:00', updatedAt: '2027-03-04T10:00:00+07:00', body: 'new words', mood: 3 },
    ]);
    expect(t.db.select().from(tags).all()).toEqual([]);
  });

  it('never turns to a new page, even after a day in the background', () => {
    writeEarlier();
    const e = edit('entry-1');
    e.pause();
    wait(24 * 60 * 60_000);
    e.resume();
    expect(e.getSnapshot()).toMatchObject({ page: 0, hasContent: true });
  });

  it("leaves today's unfinished entry open", () => {
    writeEarlier();
    const today = openApp();
    today.setBody('unfinished');
    today.pause();
    const e = edit('entry-1');
    e.setBody('changed');
    e.flush();
    expect(openApp().getBody()).toBe('unfinished');
    e.letFall();
    expect(openApp().getBody()).toBe('unfinished');
  });

  it('lets an entry fall with its latest words, and nothing late brings it back', () => {
    writeEarlier();
    const e = edit('entry-1');
    e.setBody('last words');
    expect(e.letFall()).toBe(true);
    e.setBody('last words!'); // the keyboard commits late
    e.pause();
    expect(rows()[0]).toMatchObject({ body: 'last words', deletedAt: '2027-03-04T10:00:00+07:00' });
  });

  it('does not let an entry fall while its words are unsaved', () => {
    writeEarlier();
    const e = edit('entry-1');
    breakDisk();
    e.setBody('last words');
    expect(e.letFall()).toBe(false);
    repairDisk();
    wait(RETRY_SAVE_MS);
    expect(rows()[0]).toMatchObject({ body: 'last words', deletedAt: null });
  });
});

describe("today's page after its entry changed elsewhere", () => {
  const openWith = (text: string) => {
    const s = openApp();
    s.setBody(text);
    s.flush();
    return s;
  };
  const changeElsewhere = (body: string) =>
    saveEntry(t.db, { ...loadEntry(t.db, 'entry-1')!, body, mood: 2 }, 'unchanged');

  it('shows the edited text instead of overwriting it with its own', () => {
    const s = openWith('first');
    changeElsewhere('first, corrected');
    s.resume();
    expect(s.getBody()).toBe('first, corrected');
    expect(s.getSnapshot()).toMatchObject({ page: 1, mood: 2 });
    s.setBody('first, corrected and more');
    s.flush();
    expect(rows()).toMatchObject([{ body: 'first, corrected and more', mood: 2 }]);
  });

  it('turns to a blank page if the entry was deleted, and does not revive it', () => {
    const s = openWith('regretted');
    new EntrySession({ db: t.db, clock: () => now, newId: () => 'never', dayStartHour: 0, editing: rows()[0]! }).letFall();
    s.resume();
    expect(s.getSnapshot()).toMatchObject({ hasContent: false, startedAt: null });
    s.setBody('something else');
    s.flush();
    expect(rows().map((r) => [r.body, r.deletedAt === null])).toEqual([
      ['regretted', false],
      ['something else', true],
    ]);
  });

  it('shows a cleared entry again once it is restored', () => {
    const s = openWith('cleared by mistake');
    s.setBody('');
    s.flush();
    restoreEntry(t.db, 'entry-1');
    s.resume();
    expect(s.getBody()).toBe('cleared by mistake');
  });

  it('stays put when nothing changed', () => {
    const s = openWith('same');
    s.resume();
    expect(s.getSnapshot().page).toBe(0);
  });
});

describe('snapshots', () => {
  it('do not change on every keystroke, only when the screen needs to', () => {
    const s = openApp();
    const seen = jest.fn();
    s.subscribe(seen);
    s.setBody('a');
    s.setBody('ab');
    s.setBody('abc');
    wait(SAVE_AFTER_MS);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('the open-entry note is not mistaken for a setting', () => {
    const s = openApp();
    s.setBody('x');
    s.flush();
    expect(t.db.select().from(settings).all()).toHaveLength(1);
    expect(loadSettings(t.db)).toEqual(DEFAULT_SETTINGS);
  });
});
