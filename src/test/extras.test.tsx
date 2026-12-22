import { AccessibilityInfo } from 'react-native';

import { saveEntry } from '@/journal/entriesRepo';
import { loadSettings } from '@/settings/repo';
import { motion, themes } from '@/theme/tokens';

import {
  control,
  input,
  leaveApp,
  mockPhone,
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

beforeEach(() => setUpApp(new Date(2026, 11, 22, 9, 30)));
afterEach(tearDownApp);

const add = (id: string, day: string, body: string) =>
  saveEntry(testDb(), { id, day, createdAt: `${day}T08:00:00+07:00`, updatedAt: `${day}T08:00:00+07:00`, body, mood: 5 }, 'finished');
const settings = () => loadSettings(testDb());

describe('search', () => {
  it('finds as you type, and opens the day', async () => {
    add('a', '2026-11-03', 'long **walk** home');
    add('b', '2026-12-01', 'stayed in');
    await openApp();
    await press('journal');
    await press('search');
    expect(input().props.autoFocus).toBe(true);
    await type('wal');
    await wait(150);
    expect(visibleText()).toContain('one entry');
    expect(visibleText()).toContain('long walk home');
    await press(/tuesday, 3 november/);
    expect(visibleText()).toContain('08:00 · clear');
  });

  it('says so when nothing matches, and finds what was just written', async () => {
    await openApp();
    await type('fresh words');
    await press('journal');
    await press('search');
    await type('zebra');
    await wait(150);
    expect(visibleText()).toContain('nothing with that in it.');
    await type('fresh');
    await wait(150);
    expect(visibleText()).toContain('one entry');
  });
});

describe('stones', () => {
  it('shows the year, opens a day, and turns to other years', async () => {
    add('a', '2026-12-01', 'one two three');
    add('b', '2024-05-05', 'long ago');
    await openApp();
    await press('journal');
    await press('stones');
    expect(visibleText()).toContain('2026');
    expect(control('year after')).toBeUndefined();
    await press('year before');
    expect(visibleText()).toContain('2024'); // 2025 has nothing to show
    await press('year after');
    await press('tuesday, 1 december, 3 words');
    expect(visibleText()).toContain('one two three');
  });

  it('early in January, opens on last year', async () => {
    await tearDownApp();
    await setUpApp(new Date(2027, 0, 1, 9, 30));
    add('a', '2026-12-31', 'x');
    await openApp();
    await press('journal');
    await press('stones');
    expect(control(/31 december/)).toBeDefined();
  });

  it('an empty journal offers neither', async () => {
    await openApp();
    await press('journal');
    expect(control('stones')).toBeUndefined();
    expect(control('search')).toBeUndefined();
  });
});

describe('the reminder', () => {
  it('is off until asked for, then kept at the chosen time', async () => {
    await openApp();
    expect(mockPhone.reminder).toBeNull();
    await press('settings');
    await press('a quiet reminder each day');
    expect(mockPhone.reminder).toBe(21 * 60);
    await press('an hour later');
    await press('5 minutes earlier');
    expect(visibleText()).toContain('at 21:55');
    expect(mockPhone.reminder).toBe(21 * 60 + 55);
    for (let i = 0; i < 3; i++) await press('an hour later');
    expect(visibleText()).toContain('at 00:55');

    mockPhone.reminder = null; // as if Android had lost it
    await restartApp();
    expect(mockPhone.reminder).toBe(55);
    await press('settings');
    await press('a quiet reminder each day');
    expect(mockPhone.reminder).toBeNull();
  });

  it('stays off when Android says no, and says where to change that', async () => {
    mockPhone.allowsNotifications = false;
    await openApp();
    await press('settings');
    await press('a quiet reminder each day');
    expect(settings().reminderEnabled).toBe(false);
    expect(control('open the phone’s settings')).toBeDefined();
  });

  it('goes when everything is erased', async () => {
    await openApp();
    await press('settings');
    await press('a quiet reminder each day');
    await press('erase everything');
    await press('erase everything');
    await press('erase it all');
    expect(mockPhone.reminder).toBeNull();
  });
});

describe('the wooden block', () => {
  it('sounds when an entry closes, only if turned on', async () => {
    await openApp();
    await type('one');
    await press('done');
    expect(mockPhone.woodTaps).toBe(0);
    await wait(motion.closingCircle);
    await wait(motion.settle);
    await press('settings');
    await press('the sound of a wooden block');
    expect(mockPhone.woodTaps).toBe(1); // so you hear what you chose
    await press('back');
    await type('two');
    await press('done');
    expect(mockPhone.woodTaps).toBe(2);
  });
});

describe('ink that dries', () => {
  it('uses the colours of the theme, on every new page', async () => {
    await openApp();
    expect(mockPhone.ink).toEqual([themes.washi.colors.inkFresh, themes.washi.colors.ink]);
    await press('settings');
    await press('sumi');
    await press('back');
    expect(mockPhone.ink).toEqual([themes.sumi.colors.inkFresh, themes.sumi.colors.ink]);
    mockPhone.ink = null;
    await type('morning');
    await leaveApp();
    await wait(31 * 60_000);
    await returnToApp();
    expect(mockPhone.ink).not.toBeNull();
  });

  it('does not when the phone asks for less motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await openApp();
    expect(mockPhone.ink).toBeNull();
  });
});
