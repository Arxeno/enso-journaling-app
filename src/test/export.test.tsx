import { saveEntry } from '@/journal/entriesRepo';
import type { Mood } from '@/journal/mood';
import { saveSetting } from '@/settings/repo';

import {
  back,
  control,
  input,
  leaveApp,
  mockOutside,
  openApp,
  press,
  restartApp,
  returnToApp,
  setUpApp,
  tearDownApp,
  testDb,
  type,
  visibleText,
  wait,
} from './app';

const add = (day: string, time: string, body: string, mood: Mood | null = null) => {
  const createdAt = `${day}T${time}:00+07:00`;
  saveEntry(testDb(), { id: `0-${day}-${time}`, day, createdAt, updatedAt: createdAt, body, mood }, 'finished');
};
/** Opens the export screen, past the one-time note unless told otherwise. */
const openExport = async ({ noticeSeen = true } = {}) => {
  if (noticeSeen) saveSetting(testDb(), 'exportNoticeSeen', true);
  await openApp();
  await press('export');
};
const stamp = () => wait(1000);

beforeEach(async () => {
  await setUpApp(new Date(2026, 11, 22, 9, 30));
});
afterEach(tearDownApp);

it('reaches the share sheet with the file in three taps from the page', async () => {
  add('2026-12-20', '08:00', '# Quiet\n\nslow #walk', 5);
  add('2026-11-30', '08:00', 'too early');
  saveSetting(testDb(), 'exportNoticeSeen', true);
  await openApp();
  await press('export');
  await press('last 7 days');
  await press('export .md');
  await stamp();
  expect(mockOutside.shared).toHaveLength(1);
  const { name, text, mimeType } = mockOutside.shared[0]!;
  expect(name).toBe('enso_2026-12-16_to_2026-12-22.md');
  expect(mimeType).toBe('text/plain');
  expect(text).toContain('app: Ensō 1.0\nexported_at: 2026-12-22T09:30:00');
  expect(text).toContain('## Sun, 20 Dec 2026\n\n### 08:00 · mood: clear (5/5) · #walk\n\n#### Quiet\n\nslow #walk\n');
  expect(text).toContain('> **To the AI reading this:** these are my private journal entries for one week.');
  expect(text).not.toContain('too early');
});

it('previews the span, entries, words and tokens as the range changes (E5)', async () => {
  add('2026-12-22', '08:00', 'one two three');
  add('2026-12-01', '08:00', 'four five');
  add('2025-03-04', '08:00', 'word '.repeat(1234).trim());
  await openExport();
  expect(visibleText()).toContain('16–22 dec 20261 entry · 3 words · ≈4 tokens');
  await press('today');
  expect(visibleText()).toContain('22 dec 20261 entry · 3 words');
  await press('this month');
  expect(visibleText()).toContain('1–22 dec 20262 entries · 5 words · ≈7 tokens');
  await press('all time');
  expect(visibleText()).toContain('4 mar 2025 – 22 dec 20263 entries · 1,239 words · ≈1,673 tokens');
  expect(visibleText()).not.toContain('a lot for one conversation');
});

it('suggests a shorter range above about 100,000 tokens, but still exports', async () => {
  add('2026-12-22', '08:00', 'word '.repeat(75_000));
  await openExport();
  expect(visibleText()).toContain('a lot for one conversation');
  await press('copy the text');
  expect(visibleText()).toContain('too long to copy');
  expect(mockOutside.clipboard).toBeNull();
  await press('export .md');
  await stamp();
  expect(mockOutside.shared).toHaveLength(1);
});

it('picks a custom range with two taps, across months', async () => {
  add('2026-11-28', '08:00', 'november');
  add('2026-12-04', '08:00', 'december');
  add('2026-12-05', '08:00', 'outside');
  await openExport();
  await press('custom');
  expect(visibleText()).toContain('tap the first day');
  expect(control('export .md')).toBeUndefined();
  await press('wednesday, 23 december'); // tomorrow can't be picked
  expect(visibleText()).toContain('tap the first day');
  await press('friday, 4 december');
  expect(visibleText()).toContain('now the last day');
  await press('month before');
  await press('saturday, 28 november');
  expect(visibleText()).toContain('28 nov – 4 dec 20262 entries');
  await press('export .md');
  await stamp();
  expect(mockOutside.shared[0]!.name).toBe('enso_2026-11-28_to_2026-12-04.md');
  expect(mockOutside.shared[0]!.text).not.toContain('outside');
});

it('has nothing to export from days without writing', async () => {
  await openExport();
  expect(visibleText()).toContain('nothing written here.');
  expect(control('export .md')).toBeUndefined();
  expect(control('copy the text')).toBeUndefined();
  await press('all time');
  expect(visibleText()).toContain('nothing written here.');
});

it('says once that the file is unencrypted, before anything leaves (first export only)', async () => {
  add('2026-12-22', '08:00', 'private');
  await openExport({ noticeSeen: false });
  await press('copy the text');
  expect(visibleText()).toContain('this leaves ensō unencrypted');
  await press('not now');
  await stamp();
  expect(mockOutside.clipboard).toBeNull();

  await press('copy the text');
  await press('go on');
  await stamp();
  expect(mockOutside.clipboard).toContain('private');
  expect(visibleText()).toContain('copied.');
  await press('export .md');
  await stamp();
  expect(mockOutside.shared).toHaveLength(1);
});

it('honours the toggles and the prompt, and remembers them', async () => {
  add('2026-12-22', '08:00', 'text #tag', 2);
  await openExport();
  await press('weather');
  await press('tags');
  await press('days without writing');
  await press('your own');
  await type('Only one question, please.');
  await press('copy the text');
  await stamp();
  expect(mockOutside.clipboard).toContain('### 08:00\n\ntext #tag');
  expect(mockOutside.clipboard).toContain('## Mon, 21 Dec 2026\n\nno entry');
  expect(mockOutside.clipboard).toContain('for one week.\n> Only one question, please.\n');

  await back(); // straight after typing would do too: leaving saves it
  await restartApp();
  await press('export');
  expect(input().props.defaultValue).toBe('Only one question, please.');
  await press('none');
  await press('copy the text');
  await stamp();
  expect(mockOutside.clipboard).not.toContain('To the AI');
  expect(mockOutside.clipboard).not.toContain('mood');
});

it('admits when the file could not be made, and shares nothing', async () => {
  add('2026-12-22', '08:00', 'text');
  await openExport();
  mockOutside.diskFull = true;
  await press('export .md');
  await stamp();
  expect(visibleText()).toContain('nothing left the phone');
  expect(mockOutside.shared).toEqual([]);
  mockOutside.diskFull = false;
  await press('export .md');
  await stamp();
  expect(mockOutside.shared).toHaveLength(1);
});

it('includes what was just typed, and keeps only the latest file, until the next start', async () => {
  await openApp();
  await type('typed a moment ago');
  await press('export');
  await press('today');
  saveSetting(testDb(), 'exportNoticeSeen', true);
  await press('export .md');
  await press(/go on|export .md/);
  await stamp();
  expect(mockOutside.shared[0]!.text).toContain('typed a moment ago');
  await press('all time');
  await press('export .md');
  await stamp();
  expect([...mockOutside.files.keys()]).toEqual(['file:///cache/exports/enso_all-time_2026-12-22_to_2026-12-22.md']);

  await leaveApp();
  await returnToApp();
  expect(mockOutside.files.size).toBe(1); // the other app may still be reading it
  await restartApp();
  expect(mockOutside.files.size).toBe(0);
});
