import { loadSettings, saveSetting } from '@/settings/repo';
import { motion, themes } from '@/theme/tokens';

import {
  back,
  control,
  enterPin,
  input,
  mockPhone,
  openApp,
  press,
  restartApp,
  rows,
  setUpApp,
  tearDownApp,
  testDb,
  type,
  visibleText,
  wait,
} from './app';

const PIN = '271828';
const NOW = new Date(2026, 11, 22, 9, 30);
const settings = () => loadSettings(testDb());

afterEach(tearDownApp);

describe('the first launch', () => {
  beforeEach(async () => {
    await setUpApp(NOW, { onboarded: false });
    await openApp();
  });
  const toCards = async () => {
    await wait(motion.ensoIntro);
    await press('begin');
  };

  it('draws the ensō, shows three cards and a theme, then opens the page', async () => {
    expect(control('begin')).toBeUndefined(); // the circle comes first
    await toCards();
    for (const words of ['everything stays on this phone.', 'export any days for your ai.', 'lock it with your face or fingerprint.']) {
      expect(visibleText()).toContain(words);
      await press('next');
    }
    await press('sumi');
    expect(settings().theme).toBe('sumi');
    await press('start writing');
    expect(input().props).toMatchObject({ autoFocus: true, placeholder: 'begin when ready.' });
    expect(JSON.stringify(input().props.style)).toContain(themes.sumi.colors.ink);
    expect(mockPhone.prompts).toBe(0);

    await restartApp();
    expect(input().props.placeholder).toBe('begin when ready.'); // only once
  });

  it('can be skipped, leaving every default', async () => {
    await toCards();
    await press('skip');
    expect(input()).toBeDefined();
    expect(settings()).toMatchObject({ onboarded: true, theme: 'system', lockEnabled: false });
  });

  it('can turn the lock on', async () => {
    await toCards();
    await press('next');
    await press('next');
    await press('lock ensō');
    await enterPin(PIN);
    await enterPin(PIN);
    expect(visibleText()).toContain('the lock is on.');
    expect(control('lock ensō')).toBeUndefined(); // turning it off asks for the PIN, in settings
    await press('next');
    await press('start writing');
    await restartApp();
    expect(visibleText()).toContain('your journal is resting.');
  });

  it('back goes a step back', async () => {
    await toCards();
    await back();
    expect(visibleText()).toContain('a quiet place to write.');
  });
});

describe('settings', () => {
  beforeEach(async () => {
    await setUpApp(NOW);
    await openApp();
  });

  it('changes theme, text size and the start of the day at once, and keeps them', async () => {
    await press('settings');
    await press('sumi');
    await press('large');
    await press('03:00');
    await press('back');
    const style = JSON.stringify(input().props.style);
    expect(style).toContain(themes.sumi.colors.ink);
    expect(style).toContain('"fontSize":22');
    expect(settings()).toMatchObject({ theme: 'sumi', textSize: 'large', dayStartHour: 3 });
  });

  it('one soft tap when an entry closes, unless turned off', async () => {
    await type('morning');
    await press('done');
    expect(mockPhone.taps).toBe(1);
    await wait(motion.closingCircle);
    await wait(motion.settle);
    await press('settings');
    await press('a soft tap when an entry closes');
    await press('back');
    await type('evening');
    await press('done');
    expect(mockPhone.taps).toBe(1);
  });

  it('at most three glyphs on the page', () => {
    expect(['journal', 'export', 'settings'].every((name) => control(name))).toBe(true);
    expect(visibleText()).toContain('weather'); // a word, not a fourth glyph
  });
});

describe('erasing everything', () => {
  beforeEach(async () => {
    await setUpApp(NOW);
    await openApp();
    await type('secret #tag');
    await wait(500);
  });

  it('asks first, then starts over with nothing left', async () => {
    await press('settings');
    await press('erase everything');
    await press('erase everything');
    expect(rows()).toHaveLength(1);
    await press('keep my journal');
    expect(rows()).toHaveLength(1);
    await press('erase everything');
    await press('erase it all');
    expect(rows()).toEqual([]);
    await wait(motion.ensoIntro);
    await press('begin');
    await press('skip');
    expect(input().props).toMatchObject({ defaultValue: '', placeholder: 'begin when ready.' });
    await type('a new start');
    await wait(500);
    expect(rows().map((row) => row.body)).toEqual(['a new start']);
  });

  it('stays behind the lock, and takes the lock with it', async () => {
    await press('settings');
    await press('lock ensō');
    await enterPin(PIN);
    await enterPin(PIN);
    await press('erase everything');
    expect(control('erase it all')).toBeUndefined();
    await enterPin('000000');
    expect(visibleText()).toContain('first, is it you?');
    await enterPin(PIN);
    await press('erase everything');
    await press('erase it all');
    expect(mockPhone.secrets.size).toBe(0);
    await restartApp();
    expect(visibleText()).not.toContain('resting');
  });
});

it('someone who already has settings keeps them through the first launch', async () => {
  await setUpApp(NOW, { onboarded: false });
  saveSetting(testDb(), 'theme', 'sumi');
  await openApp();
  await wait(motion.ensoIntro);
  await press('begin');
  await press('skip');
  expect(settings().theme).toBe('sumi');
});
