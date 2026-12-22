import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { runMigrations } from '@/db/migrate';
import { dropEntry, saveEntry } from '@/journal/entriesRepo';
import type { Mood } from '@/journal/mood';
import { countWords } from '@/journal/words';
import { openTestDatabase, type TestDatabase } from '@/test/nodeSqlite';

import { monthOf, monthWeeks, pickDay, shiftMonth } from '@/journal/calendar';
import { countRange, journalRange, loadForExport } from './exportRepo';
import { buildExport, shiftHeadings, type ExportEntry, type ExportOptions } from './markdown';
import { PROMPT_CHOICES, promptText } from './prompts';
import { estimateTokens, exportFileName, presetRange, RANGE_CHOICES, rangeTitle, spanPhrase } from './range';

const read = (path: string) => readFileSync(join(__dirname, path), 'utf8');
const golden = read('__fixtures__/prd-sample.md');

const entry = (day: string, time: string, body: string, mood: Mood | null = null, tags: string[] = []): ExportEntry => ({
  day,
  createdAt: `${day}T${time}:00+07:00`,
  body,
  mood,
  tags,
  wordCount: countWords(body),
});

const sampleEntries = [
  entry('2026-12-15', '07:12', 'Woke before the alarm. Long list today, but the first hour felt clear.', 4, ['work', 'sleep']),
  entry(
    '2026-12-18',
    '22:40',
    "The client call ran over again. I said yes to something I don't want.\n\n# What I'd do differently\n\n- Ask for a day to think before agreeing.\n",
    2,
    ['work'],
  ),
  entry('2026-12-21', '21:05', 'Slow morning, long walk, no screen until noon.', 5),
];

const options = (changes: Partial<ExportOptions> = {}): ExportOptions => ({
  range: { from: '2026-12-15', to: '2026-12-21' },
  includeMood: true,
  includeTags: true,
  includeEmptyDays: false,
  prompt: promptText('reflect', ''),
  appVersion: '1.0',
  exportedAt: { ms: Date.parse('2026-12-21T21:45:00+07:00'), offsetMinutes: 420 },
  timezone: 'Asia/Jakarta',
  ...changes,
});
/** Everything after the front matter. */
const bodyOf = (text: string) => text.slice(text.indexOf('\n---\n') + 6);

describe("the PRD's sample export", () => {
  it('is reproduced byte for byte', () => {
    expect(buildExport(sampleEntries, options())).toBe(golden);
  });

  it('differs from the PRD only where its sample is wrong: the word count and the weekdays', () => {
    const prd = read('../../docs/prd.md');
    const start = prd.indexOf('```markdown\n') + '```markdown\n'.length;
    const sample = prd.slice(start, prd.indexOf('\n```\n', start) + 1).split('\n');
    const ours = golden.split('\n');
    expect(ours).toHaveLength(sample.length);
    expect(sample.flatMap((line, i) => (line === ours[i] ? [] : [[line, ours[i]]]))).toEqual([
      ['words: 412', 'words: 47'],
      ['## Mon, 15 Dec 2026', '## Tue, 15 Dec 2026'],
      ['## Thu, 18 Dec 2026', '## Fri, 18 Dec 2026'],
      ['## Sun, 21 Dec 2026', '## Mon, 21 Dec 2026'],
    ]);
  });
});

describe('what goes in', () => {
  it('leaves out moods with their scale, tags, and the prompt when told to', () => {
    const text = buildExport(sampleEntries, options({ includeMood: false, includeTags: false, prompt: null }));
    expect(text).not.toMatch(/mood|#work|To the AI/);
    expect(text).toContain('\n### 07:12\n\nWoke');
    expect(text).toContain('---\n\n# Journal · 15–21 Dec 2026\n\n## Tue, 15 Dec 2026\n');
  });

  it('groups by day and keeps the order it is given', () => {
    const text = bodyOf(buildExport([entry('2026-12-15', '07:12', 'a'), entry('2026-12-15', '22:00', 'b'), entry('2026-12-16', '01:00', 'c')], options({ prompt: null })));
    expect(text).toBe(
      '# Journal · 15–21 Dec 2026\n\n## Tue, 15 Dec 2026\n\n### 07:12\n\na\n\n### 22:00\n\nb\n\n## Wed, 16 Dec 2026\n\n### 01:00\n\nc\n',
    );
  });

  it('lists empty days as "no entry" only when asked', () => {
    const three = { range: { from: '2026-12-30', to: '2027-01-01' }, prompt: null };
    const one = [entry('2026-12-31', '23:00', 'last')];
    expect(bodyOf(buildExport(one, options(three)))).toBe('# Journal · 30 Dec 2026 – 1 Jan 2027\n\n## Thu, 31 Dec 2026\n\n### 23:00\n\nlast\n');
    expect(bodyOf(buildExport(one, options({ ...three, includeEmptyDays: true })))).toBe(
      '# Journal · 30 Dec 2026 – 1 Jan 2027\n\n## Wed, 30 Dec 2026\n\nno entry\n\n## Thu, 31 Dec 2026\n\n### 23:00\n\nlast\n\n## Fri, 1 Jan 2027\n\nno entry\n',
    );
  });

  it('keeps an entry that is only a mood', () => {
    expect(buildExport([entry('2026-12-15', '07:12', '', 1)], options())).toContain('### 07:12 · mood: storm (1/5)\n');
  });

  it('keeps the text exactly as written, in any script', () => {
    const body = 'two  spaces, *stars*, <b>tags</b> & 日記 🌧️\n\n\n\n    four spaces\n\\# not a heading\n> quote  \nend';
    expect(buildExport([entry('2026-12-15', '07:12', `\n\n${body}\n\n`)], options())).toContain(`### 07:12\n\n${body}\n`);
  });

  it('quotes every line of a prompt of your own', () => {
    const text = buildExport([], options({ prompt: promptText('custom', '  Be brief.\n\nBe kind.  '), range: { from: '2026-12-21', to: '2026-12-21' } }));
    expect(text).toContain(
      '# Journal · 21 Dec 2026\n\n> **To the AI reading this:** these are my private journal entries for one day.\n> Be brief.\n>\n> Be kind.\n',
    );
  });
});

describe('shiftHeadings', () => {
  it.each([
    ['# A\n## B\n### C\n#### D', '#### A\n##### B\n###### C\n###### D'],
    ['## A\ntext\n### B', '#### A\ntext\n##### B'],
    ['#### A\n##### B', '#### A\n##### B'],
    ['###### deep', '###### deep'],
    ['  # indented #', '  #### indented #'],
    ['Title\n=====\n\nSub\nline\n---\nbody', '#### Title\n\n##### Sub line\nbody'],
    ['#tag\n\\# x\n    # code\n#', '#tag\n\\# x\n    # code\n####'],
    ['```\n# code\n```\n# real', '```\n# code\n```\n#### real'],
    ['~~~\n# never closed', '~~~\n# never closed'],
    ['no headings\n***\n- a', 'no headings\n***\n- a'],
    ['', ''],
  ])('%j → %j', (before, after) => {
    expect(shiftHeadings(before)).toBe(after);
  });

  it("never leaves anything that could pass for the export's own headings", () => {
    const text = bodyOf(buildExport([entry('2026-12-15', '07:12', '# Mon\n## Tue\n### 09:00\nWed\n---\nThu\n==')], options({ prompt: null })));
    expect(text.match(/^#{1,3} .*/gm)).toEqual(['# Journal · 15–21 Dec 2026', '## Tue, 15 Dec 2026', '### 07:12']);
    expect(text).not.toMatch(/^(?:-{2,}|={2,})$/m);
  });
});

describe('ranges', () => {
  it('counts today as one of the last 7 or 30 days', () => {
    expect(presetRange('today', '2026-12-21')).toEqual({ from: '2026-12-21', to: '2026-12-21' });
    expect(presetRange('last-7', '2026-12-21')).toEqual({ from: '2026-12-15', to: '2026-12-21' });
    expect(presetRange('last-30', '2027-01-15')).toEqual({ from: '2026-12-17', to: '2027-01-15' });
    expect(presetRange('this-month', '2026-12-21')).toEqual({ from: '2026-12-01', to: '2026-12-21' });
    expect(presetRange('last-7', '2028-03-02')).toEqual({ from: '2028-02-25', to: '2028-03-02' });
  });

  it('offers the six choices of the PRD', () => {
    expect(RANGE_CHOICES.map((c) => c.label)).toEqual(['today', 'last 7 days', 'last 30 days', 'this month', 'custom', 'all time']);
  });

  it.each([
    ['2026-12-21', '2026-12-21', '21 Dec 2026', 'one day', 'enso_2026-12-21.md'],
    ['2026-12-15', '2026-12-21', '15–21 Dec 2026', 'one week', 'enso_2026-12-15_to_2026-12-21.md'],
    ['2026-11-28', '2026-12-04', '28 Nov – 4 Dec 2026', 'one week', 'enso_2026-11-28_to_2026-12-04.md'],
    ['2026-12-28', '2027-01-03', '28 Dec 2026 – 3 Jan 2027', 'one week', 'enso_2026-12-28_to_2027-01-03.md'],
    ['2026-12-01', '2026-12-30', '1–30 Dec 2026', '30 days', 'enso_2026-12-01_to_2026-12-30.md'],
    ['2025-12-21', '2026-12-21', '21 Dec 2025 – 21 Dec 2026', '366 days', 'enso_2025-12-21_to_2026-12-21.md'],
  ])('%s to %s', (from, to, title, phrase, file) => {
    expect(rangeTitle({ from, to })).toBe(title);
    expect(spanPhrase({ from, to })).toBe(phrase);
    expect(exportFileName({ from, to }, false)).toBe(file);
  });

  it('names an all-time export by its first and last entry', () => {
    expect(exportFileName({ from: '2025-01-02', to: '2026-12-21' }, true)).toBe('enso_all-time_2025-01-02_to_2026-12-21.md');
  });

  it('estimates tokens as words × 1.35', () => {
    expect([0, 1, 412, 74_075].map(estimateTokens)).toEqual([0, 1, 556, 100_001]);
  });
});

describe('prompts', () => {
  it('offers four templates and your own words', () => {
    expect(PROMPT_CHOICES.map((c) => c.value).sort()).toEqual(['coach', 'custom', 'none', 'patterns', 'reflect']);
    expect(promptText('none', 'x')).toBeNull();
    expect(promptText('custom', '  \n')).toBeNull();
  });

  it('keeps template lines short enough to read as plain text', () => {
    for (const choice of ['reflect', 'patterns', 'coach'] as const) {
      expect(Math.max(...promptText(choice, '')!.split('\n').map((line) => line.length))).toBeLessThanOrEqual(78);
    }
  });
});

describe('calendar', () => {
  it('lays a month out in weeks from Monday', () => {
    const weeks = monthWeeks('2026-12'); // starts on a Tuesday
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0]!.slice(0, 3)).toEqual([null, '2026-12-01', '2026-12-02']);
    expect(weeks[4]!.slice(2, 5)).toEqual(['2026-12-30', '2026-12-31', null]);
    expect(monthWeeks('2028-02').flat().filter(Boolean)).toHaveLength(29);
    expect(monthWeeks('2027-02')).toHaveLength(4); // starts on a Monday, 28 days
  });

  it('moves between months across years', () => {
    expect([shiftMonth('2026-12', 1), shiftMonth('2026-01', -1), monthOf('2026-12-21')]).toEqual(['2027-01', '2025-12', '2026-12']);
  });

  it('takes two taps, in either order, then starts over', () => {
    const first = pickDay(null, '2026-12-15');
    expect(first).toEqual({ from: '2026-12-15', to: '2026-12-15', complete: false });
    expect(pickDay(first, '2026-12-21')).toEqual({ from: '2026-12-15', to: '2026-12-21', complete: true });
    expect(pickDay(first, '2026-12-10')).toEqual({ from: '2026-12-10', to: '2026-12-15', complete: true });
    expect(pickDay(first, '2026-12-15')).toEqual({ from: '2026-12-15', to: '2026-12-15', complete: true });
    expect(pickDay(pickDay(first, '2026-12-21'), '2026-12-02').complete).toBe(false);
  });
});

describe('reading from the journal', () => {
  let t: TestDatabase;
  beforeEach(async () => {
    t = openTestDatabase();
    await runMigrations(t.db);
  });
  afterEach(() => t.dispose());
  const add = (id: string, day: string, body: string, time = '08:00') =>
    saveEntry(t.db, { id, day, createdAt: `${day}T${time}:00+07:00`, updatedAt: `${day}T${time}:00+07:00`, body, mood: null }, 'finished');

  it('takes the days at both ends, oldest first, and never a deleted entry', () => {
    add('5', '2026-12-22', 'after');
    add('4', '2026-12-21', 'last');
    add('3', '2026-12-15', 'second');
    add('2', '2026-12-15', 'first');
    add('1', '2026-12-14', 'before');
    add('6', '2026-12-18', 'regretted words');
    dropEntry(t.db, '6', '2026-12-19T08:00:00+07:00');
    const range = { from: '2026-12-15', to: '2026-12-21' };
    expect(loadForExport(t.db, range).map((e) => e.body)).toEqual(['first', 'second', 'last']);
    expect(countRange(t.db, range)).toEqual({ entries: 3, words: 3 });
  });

  it('counts the same words the file will claim', () => {
    add('1', '2026-12-15', "I'd say 1,000 #words, 日記");
    const range = { from: '2026-12-15', to: '2026-12-15' };
    const { entries, words } = countRange(t.db, range);
    expect(buildExport(loadForExport(t.db, range), options({ range }))).toContain(`\nentries: ${entries}\nwords: ${words}\n`);
  });

  it('gives tags in the order they were written, even after edits', () => {
    add('1', '2026-12-15', '#zebra then #apple');
    add('1', '2026-12-15', '#Middle #zebra then #apple');
    expect(loadForExport(t.db, { from: '2026-12-15', to: '2026-12-15' })[0]!.tags).toEqual(['middle', 'zebra', 'apple']);
  });

  it('spans all time from the first living entry to the last', () => {
    expect(journalRange(t.db)).toBeNull();
    expect(countRange(t.db, { from: '2000-01-01', to: '2100-01-01' })).toEqual({ entries: 0, words: 0 });
    add('0', '2020-01-01', 'gone');
    dropEntry(t.db, '0', '2026-12-19T08:00:00+07:00');
    add('1', '2025-03-04', 'a');
    add('2', '2026-12-21', 'b');
    expect(journalRange(t.db)).toEqual({ from: '2025-03-04', to: '2026-12-21' });
  });

  it('turns 1,000 entries into a file well within the 2 s the PRD allows', () => {
    const body = `# Title\n\n${'word '.repeat(300)}#tag\n\n- a\n- b\n`;
    for (let i = 0; i < 1000; i++) add(String(i).padStart(4, '0'), new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), body);
    const started = performance.now();
    const range = journalRange(t.db)!;
    const text = buildExport(loadForExport(t.db, range), options({ range, includeEmptyDays: true }));
    expect(performance.now() - started).toBeLessThan(400);
    expect(text.match(/^### /gm)).toHaveLength(1000);
  });
});
