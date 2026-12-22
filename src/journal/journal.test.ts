import { MOODS, moodLabel, toMood } from './mood';
import { extractTags } from './tags';
import { canContinue, dayLabel, journalDay, timeOfDay, toIsoWithOffset, type Moment } from './time';
import { uuidV7 } from './uuid';
import { countWords } from './words';

/** The moment at which a local clock shows this ISO time with offset. */
function at(iso: string): Moment {
  const [, sign, hh, mm] = /([+-])(\d\d):(\d\d)$/.exec(iso)!;
  return { ms: Date.parse(iso), offsetMinutes: (sign === '-' ? -1 : 1) * (Number(hh) * 60 + Number(mm)) };
}

describe('journalDay (W6, the day boundary)', () => {
  it('starts a new day at midnight by default', () => {
    expect(journalDay(at('2026-12-21T23:59:59+07:00'), 0)).toBe('2026-12-21');
    expect(journalDay(at('2026-12-22T00:00:00+07:00'), 0)).toBe('2026-12-22');
  });

  it.each([1, 2, 3, 4, 5])('keeps the small hours on the previous day until %i:00', (hour) => {
    const before = at(`2026-12-22T0${hour - 1}:59:59+07:00`);
    const after = at(`2026-12-22T0${hour}:00:00+07:00`);
    expect(journalDay(before, hour)).toBe('2026-12-21');
    expect(journalDay(after, hour)).toBe('2026-12-22');
  });

  it('crosses months, years and leap days', () => {
    expect(journalDay(at('2027-01-01T01:30:00+07:00'), 3)).toBe('2026-12-31');
    expect(journalDay(at('2028-03-01T01:30:00+07:00'), 3)).toBe('2028-02-29');
    expect(journalDay(at('2027-03-01T01:30:00+07:00'), 3)).toBe('2027-02-28');
  });

  it('uses the local date, not the UTC date', () => {
    // 06:00 in Jakarta is still the 21st in UTC; 20:00 in New York is already the 22nd.
    expect(journalDay(at('2026-12-22T06:00:00+07:00'), 0)).toBe('2026-12-22');
    expect(journalDay(at('2026-12-21T20:00:00-05:00'), 0)).toBe('2026-12-21');
  });

  it('follows the wall clock when daylight saving skips or repeats an hour', () => {
    // New York, 8 Mar 2026: 01:59 -05:00 is followed by 03:00 -04:00.
    expect(journalDay(at('2026-03-08T01:59:59-05:00'), 3)).toBe('2026-03-07');
    expect(journalDay(at('2026-03-08T03:00:00-04:00'), 3)).toBe('2026-03-08');
    // 1 Nov 2026: 01:30 happens twice; both are before a 02:00 start.
    expect(journalDay(at('2026-11-01T01:30:00-04:00'), 2)).toBe('2026-10-31');
    expect(journalDay(at('2026-11-01T01:30:00-05:00'), 2)).toBe('2026-10-31');
  });
});

describe('time formatting', () => {
  it.each(['2026-12-15T07:12:03+07:00', '2026-06-01T00:00:00+05:45', '2026-12-31T23:59:59-03:30', '2026-01-01T12:00:00+00:00'])(
    'round-trips %s',
    (iso) => {
      expect(toIsoWithOffset(at(iso))).toBe(iso);
      expect(Date.parse(toIsoWithOffset(at(iso)))).toBe(at(iso).ms);
    },
  );

  it('shows the time as written and the day as a lowercase label', () => {
    expect(timeOfDay('2026-12-15T07:12:03+07:00')).toBe('07:12');
    expect(dayLabel('2026-12-22', '2026-12-22')).toBe('tuesday, 22 december');
    expect(dayLabel('2026-03-01', '2026-12-22')).toBe('sunday, 1 march');
    expect(dayLabel('2025-12-31', '2026-01-01')).toBe('wednesday, 31 december 2025');
  });
});

describe('canContinue (reopening within 30 minutes)', () => {
  const entry = { day: '2026-12-21', lastEditMs: at('2026-12-21T23:20:00+07:00').ms };

  it('carries on up to 30 minutes after the last edit', () => {
    expect(canContinue(entry, at('2026-12-21T23:50:00+07:00'), 0)).toBe(true);
    expect(canContinue(entry, at('2026-12-21T23:50:01+07:00'), 0)).toBe(false);
  });

  it('never carries on past the day boundary', () => {
    const late = { ...entry, lastEditMs: at('2026-12-21T23:55:00+07:00').ms };
    expect(canContinue(late, at('2026-12-22T00:01:00+07:00'), 0)).toBe(false);
    expect(canContinue(late, at('2026-12-22T00:01:00+07:00'), 3)).toBe(true);
  });

  it('starts fresh if the stored time is far in the future (the clock was wrong)', () => {
    expect(canContinue({ ...entry, lastEditMs: at('2026-12-21T23:59:00+07:00').ms }, at('2026-12-21T09:00:00+07:00'), 0)).toBe(false);
  });
});

describe('countWords', () => {
  it.each<[string, number]>([
    ['', 0],
    ['  \n\n ', 0],
    ['Slow morning, long walk, no screen until noon.', 8],
    ["I said yes to something I don't want.", 8],
    ['She’s mid-day tired — again', 4],
    ['# Heading\n\n- **bold** and *italic*\n- [ ] ---', 4],
    ['1. first\n2) second\n10. tenth', 3],
    ['paid 1,000.50 at 07:12', 4],
    ['café naïve cafe\u0301', 3],
    ['我今天很累', 5],
    ['今日は walk した', 6],
    ['오늘은 조금 피곤하다', 3],
    ['हिन्दी में लिखा', 3],
    ['🌧️ rain 🙂', 1],
    ['#work #slow-day', 2],
  ])('%j has %i', (text, expected) => {
    expect(countWords(text)).toBe(expected);
  });
});

describe('extractTags', () => {
  it.each<[string, string[]]>([
    ['no tags here', []],
    ['#work then #sleep', ['work', 'sleep']],
    ['#Work and #work again', ['work']],
    ['(#calm) "#slow-day", #two_words.', ['calm', 'slow-day', 'two_words']],
    ['# heading\n## another\n#tag', ['tag']],
    ['issue #12, #2026goals', ['2026goals']],
    ['https://a.com/#top a.com/page#x mail&#39;s c#sharp', []],
    ['`#code` and #real', ['real']],
    ['```\n#include\n```\n#after', ['after']],
    ['~~~\n#never closed', []],
    ['#kopi #日記 #café #cafe\u0301', ['kopi', '日記', 'café']],
    ['#work- #_ #--', ['work']],
  ])('%j → %j', (text, expected) => {
    expect(extractTags(text)).toEqual(expected);
  });
});

describe('mood', () => {
  it('stores five weathers as 5 to 1, as the PRD says', () => {
    expect(MOODS.map((m) => [m.value, m.label])).toEqual([
      [5, 'clear'],
      [4, 'light cloud'],
      [3, 'overcast'],
      [2, 'rain'],
      [1, 'storm'],
    ]);
    expect(moodLabel(2)).toBe('rain');
  });

  it('treats unknown stored values as unset', () => {
    expect([null, 0, 6, 2.5].map(toMood)).toEqual([null, null, null, null]);
    expect(toMood(4)).toBe(4);
  });
});

describe('uuidV7', () => {
  it('matches the RFC 9562 example', () => {
    const random = Uint8Array.from([0x0c, 0xc3, 0x18, 0xc4, 0xdc, 0x0c, 0x0c, 0x07, 0x39, 0x8f]);
    expect(uuidV7(0x017f22e279b0, random)).toBe('017f22e2-79b0-7cc3-98c4-dc0c0c07398f');
  });

  it('sorts by time', () => {
    const high = new Uint8Array(10).fill(255);
    const low = new Uint8Array(10);
    const t = Date.parse('2026-12-22T09:00:00+07:00');
    expect(uuidV7(t, high) < uuidV7(t + 1, low)).toBe(true);
  });
});
