import { dropEntry, saveEntry } from '@/journal/entriesRepo';
import type { Mood } from '@/journal/mood';

import {
  back,
  control,
  exec,
  input,
  leaveApp,
  openApp,
  pageText,
  press,
  restartApp,
  returnToApp,
  rows,
  setUpApp,
  tearDownApp,
  testDb,
  type,
  visibleText,
  wait,
} from './app';

/** An entry already in the journal. Ids sort by time, as real ones do. */
const add = (day: string, time: string, body: string, mood: Mood | null = null) => {
  const createdAt = `${day}T${time}:00+07:00`;
  saveEntry(testDb(), { id: `0-${day}-${time}`, day, createdAt, updatedAt: createdAt, body, mood }, 'finished');
};

beforeEach(async () => {
  await setUpApp(new Date(2026, 11, 22, 9, 30));
});
afterEach(tearDownApp);

describe('timeline (B1)', () => {
  it('shows days newest first, with the time, weather and opening of each entry', async () => {
    add('2025-12-31', '23:10', 'last year');
    add('2026-12-15', '07:12', '# Woke *early*\n\nLong list today.', 4);
    add('2026-12-18', '22:40', 'the call ran over');
    add('2026-12-18', '08:05', 'coffee');
    await openApp();
    await press('journal');
    const text = visibleText();
    const order = ['friday, 18 december', '22:40', 'the call ran over', '08:05', 'coffee', 'tuesday, 15 december', '07:12 · light cloud', 'Woke early', 'Long list today.', 'wednesday, 31 december 2025', 'last year'];
    expect(order.map((part) => text.indexOf(part))).toEqual([...order.map((part) => text.indexOf(part))].sort((a, b) => a - b));
    expect(order.every((part) => text.includes(part))).toBe(true);
    expect(text).not.toContain('*');
    expect(control('fallen leaves')).toBeUndefined();
  });

  it('is calm about an empty journal', async () => {
    await openApp();
    await press('journal');
    expect(visibleText()).toContain('nothing here yet. that’s fine.');
  });

  it("includes what was just typed on today's page", async () => {
    await openApp();
    await type('written a moment ago');
    await press('journal'); // before the autosave delay is over
    expect(visibleText()).toContain('written a moment ago');
  });
});

describe('day view', () => {
  it('reads in the order written, with Markdown drawn', async () => {
    add('2026-12-18', '22:40', "The call.\n\n#### What I'd do\n\n- Ask for **a day**", 2);
    add('2026-12-18', '08:05', 'coffee');
    await openApp();
    await press('journal');
    await press(/^friday, 18 december/);
    const text = visibleText();
    expect(text).toContain("08:05coffee22:40 · rainThe call.What I'd do•Ask for a day");
  });

  it('opens an entry to edit and shows the change on the way back', async () => {
    add('2026-12-18', '08:05', 'cofee');
    await openApp();
    await press('journal');
    await press(/^friday/);
    await press(/cofee/);
    expect(pageText()).toBe('cofee');
    expect(input().props.autoFocus).toBe(true);
    await type('coffee');
    await press('done');
    expect(visibleText()).toContain('08:05coffee');
    expect(rows()).toMatchObject([{ body: 'coffee', day: '2026-12-18', createdAt: '2026-12-18T08:05:00+07:00' }]);
    await back();
    expect(visibleText()).toContain('coffee');
  });

  it('saves an edit when leaving with the back button', async () => {
    add('2026-12-18', '08:05', 'before');
    await openApp();
    await press('journal');
    await press(/^friday/);
    await press(/before/);
    await type('after');
    await back();
    expect(rows()[0]!.body).toBe('after');
    expect(visibleText()).toContain('08:05after');
  });

  it('will not go back while an edit cannot be saved', async () => {
    add('2026-12-18', '08:05', 'before');
    await openApp();
    await press('journal');
    await press(/^friday/);
    await press(/before/);
    exec("CREATE TRIGGER broken BEFORE INSERT ON entries BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await type('precious');
    await back();
    await press('done');
    expect(visibleText()).toContain('not saved yet');
    exec('DROP TRIGGER broken');
    await back();
    expect(rows()[0]!.body).toBe('precious');
    expect(visibleText()).toContain('08:05precious');
  });
});

describe('fallen leaves (B5)', () => {
  it('lets an entry fall and brings it back whole', async () => {
    add('2026-12-18', '08:05', 'let go #tag', 3);
    await openApp();
    await press('journal');
    await press(/^friday/);
    await press(/let go/);
    await press('move to fallen leaves');
    expect(visibleText()).toContain('nothing left on this day.');
    await back();
    expect(visibleText()).toContain('nothing here yet');

    await press('fallen leaves');
    expect(visibleText()).toContain('friday, 18 december08:05 · overcastlet go #tag30 more days');
    await press('bring back');
    expect(visibleText()).toContain('nothing has fallen.');
    await back();
    expect(visibleText()).toContain('08:05 · overcastlet go #tag');
    expect(rows()).toMatchObject([{ body: 'let go #tag', mood: 3, deletedAt: null }]);
  });

  it('asks before emptying, and empties only when told to', async () => {
    add('2026-12-18', '08:05', 'live');
    add('2026-12-19', '08:05', 'gone');
    dropEntry(testDb(), '0-2026-12-19-08:05', '2026-12-20T08:00:00+07:00');
    await openApp();
    await press('journal');
    await press('fallen leaves');
    await press('empty fallen leaves');
    expect(visibleText()).toContain('will be gone for good');
    await press('keep them');
    expect(rows()).toHaveLength(2);
    await press('empty fallen leaves');
    await press('let them go');
    expect(rows().map((r) => r.body)).toEqual(['live']);
    expect(visibleText()).toContain('nothing has fallen.');
  });

  it('clears leaves older than 30 days when the app opens', async () => {
    add('2026-11-01', '08:05', 'long gone');
    add('2026-11-02', '08:05', 'recent');
    dropEntry(testDb(), '0-2026-11-01-08:05', '2026-11-20T08:00:00+07:00');
    dropEntry(testDb(), '0-2026-11-02-08:05', '2026-12-20T08:00:00+07:00');
    await openApp();
    expect(rows().map((r) => r.body)).toEqual(['recent']);
  });
});

describe("today's page and the journal share one entry", () => {
  const editTodayFromJournal = async (from: string) => {
    await press('journal');
    await press(/^tuesday, 22 december/);
    await press(new RegExp(from));
  };

  it('an edit made in the journal is not overwritten by the page underneath', async () => {
    await openApp();
    await type('first');
    await editTodayFromJournal('first');
    await type('first, corrected');
    await press('done');
    await back();
    await back();
    expect(pageText()).toBe('first, corrected');
    await type('first, corrected and more');
    await wait(500);
    expect(rows().map((r) => r.body)).toEqual(['first, corrected and more']);
  });

  it('an entry deleted in the journal leaves a blank page and stays deleted', async () => {
    await openApp();
    await type('regretted');
    await editTodayFromJournal('regretted');
    await press('move to fallen leaves');
    await back();
    await back();
    expect(pageText()).toBe('');
    await wait(1000); // ids sort by the millisecond an entry began
    await type('better');
    await wait(500);
    await leaveApp();
    expect(rows().map((r) => [r.body, r.deletedAt === null])).toEqual([
      ['regretted', false],
      ['better', true],
    ]);
  });
});

describe('coming back to the app', () => {
  it('stays on the same screen after a short while, and opens today after a long one', async () => {
    add('2026-12-18', '08:05', 'coffee');
    await openApp();
    await press('journal');
    await leaveApp();
    await wait(5 * 60_000);
    await returnToApp();
    expect(visibleText()).toContain('coffee');

    await press(/^friday/);
    await press(/coffee/);
    await type('coffee, changed');
    await leaveApp();
    await wait(31 * 60_000);
    await returnToApp();
    expect(input().props.placeholder).toBe('begin when ready.');
    expect(rows()[0]!.body).toBe('coffee, changed');
  });

  it('keeps an edit to an earlier entry after a restart, and opens today', async () => {
    add('2026-12-18', '08:05', 'coffee');
    await openApp();
    await press('journal');
    await press(/^friday/);
    await press(/coffee/);
    await type('coffee and rain');
    await wait(500);
    await restartApp();
    expect(rows()[0]!.body).toBe('coffee and rain');
    expect(pageText()).toBe('');
  });
});
