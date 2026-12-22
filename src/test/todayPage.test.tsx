import { Dimensions } from 'react-native';

import { motion, themes, writingStyle } from '@/theme/tokens';

import {
  back,
  control,
  exec,
  hideKeyboard,
  input,
  leaveApp,
  meanwhile,
  mockPhone,
  openApp,
  pageText,
  press,
  restartApp,
  returnToApp,
  rows,
  setPhoneTheme,
  setSelection,
  setUpApp,
  tearDownApp,
  touch,
  type,
  visibleText,
  wait,
  windowBlur,
} from './app';

beforeEach(async () => {
  await setUpApp(new Date(2026, 11, 22, 9, 30));
  await openApp();
});
afterEach(tearDownApp);

it('opens on a blank page for today, focused, with nothing to finish yet', () => {
  expect(input().props).toMatchObject({ autoFocus: true, placeholder: 'begin when ready.', multiline: true });
  expect(visibleText()).toContain('tuesday, 22 december');
  expect(control('done')).toBeUndefined();
});

it('saves what is typed after a pause and shows when the entry began', async () => {
  await type('Slow morning.');
  expect(rows()).toHaveLength(0);
  await wait(500);
  expect(rows()).toMatchObject([{ body: 'Slow morning.', day: '2026-12-22', wordCount: 2 }]);
  expect(visibleText()).toContain('09:30');
});

it('gives a page that starts empty its line height, once, with the first letter', async () => {
  const { lineHeight } = writingStyle('medium');
  expect(mockPhone.spacedLines).toEqual([]);
  await type('S');
  await type('Slow morning.');
  expect(mockPhone.spacedLines).toEqual([lineHeight]);
  await press('done');
  await wait(motion.closingCircle + motion.settle);
  await type('Again.');
  expect(mockPhone.spacedLines).toEqual([lineHeight, lineHeight]);
});

it('leaves the line height of a page that opens with text to React Native', async () => {
  await type('Slow morning.');
  await wait(500);
  await restartApp();
  mockPhone.spacedLines = [];
  await type('Slow morning. More.');
  expect(mockPhone.spacedLines).toEqual([]);
});

it('saves when the app is left, before any timer', async () => {
  await type('half a thou');
  await leaveApp();
  expect(rows()[0]!.body).toBe('half a thou');
});

it('saves when the window loses focus', async () => {
  await type('half');
  await windowBlur();
  expect(rows()[0]!.body).toBe('half');
});

it('done keeps the entry, then turns to a blank page that waits quietly', async () => {
  await type('morning');
  await press('done');
  expect(rows()[0]!.body).toBe('morning');
  await wait(motion.closingCircle);
  await wait(motion.settle);
  expect(input().props).toMatchObject({ autoFocus: false, placeholder: 'kept. begin again when ready.' });

  await type('evening');
  await wait(500);
  expect(rows().map((r) => r.body)).toEqual(['morning', 'evening']);
});

it('focus mode: controls leave after 3 s of typing and return at the top edge', async () => {
  await type('a');
  await wait(motion.chromeIdle - 1);
  expect(control('done')).toBeDefined();
  await wait(1);
  expect(control('done')).toBeUndefined();
  expect(control('set the weather')).toBeUndefined();

  await touch('show controls');
  await wait(200);
  expect(control('done')).toBeDefined();
  await wait(60_000);
  expect(control('done')).toBeDefined(); // they stay until typing starts again
});

it('controls come back when the keyboard is put away', async () => {
  await type('a');
  await wait(motion.chromeIdle);
  await hideKeyboard();
  expect(control('done')).toBeDefined();
});

it('picks one of five weathers, and can take it back', async () => {
  await type('text');
  await press('set the weather');
  expect(['clear', 'light cloud', 'overcast', 'rain', 'storm'].every((w) => control(w))).toBe(true);
  await press('rain');
  expect(rows()[0]!.mood).toBe(2);
  expect(control('weather: rain')).toBeDefined();
  expect(control('storm')).toBeUndefined();

  await press('weather: rain');
  await press('leave it unsaid');
  expect(rows()[0]!.mood).toBeNull();
});

it('the back button closes the weather, not the app', async () => {
  await press('set the weather');
  await back();
  expect(control('storm')).toBeUndefined();
});

it('keeps unsaved text when the phone turns dark or its text size changes mid-sentence', async () => {
  await type('unsaved words');
  await setPhoneTheme('dark');
  expect(JSON.stringify(input().props.style)).toContain(themes.sumi.colors.ink);
  expect(pageText()).toBe('unsaved words');
  expect(setSelection).toHaveBeenLastCalledWith(13, 13); // the cursor stays at the end

  await type('more unsaved words');
  const window = Dimensions.get('window');
  const screen = Dimensions.get('screen');
  await meanwhile(() => Dimensions.set({ window: { ...window, fontScale: 1.5 }, screen }));
  expect(pageText()).toBe('more unsaved words');
  await meanwhile(() => Dimensions.set({ window, screen }));
});

it('reopened, carries on where the text ended', async () => {
  await type('first line');
  await wait(500);
  await restartApp();
  expect(pageText()).toBe('first line');
  expect(setSelection).toHaveBeenLastCalledWith(10, 10);
  expect(control('done')).toBeDefined();
});

it('says so when a save fails, and stops saying so once it works', async () => {
  exec("CREATE TRIGGER broken BEFORE INSERT ON entries BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await type('precious');
  await wait(500);
  expect(visibleText()).toContain('not saved yet');
  await press('done');
  await wait(motion.closingCircle);
  await wait(motion.settle);
  expect(pageText()).toBe('');
  expect(visibleText()).toContain('not saved yet');
  exec('DROP TRIGGER broken');
  await wait(2000);
  expect(visibleText()).not.toContain('not saved yet');
  expect(rows()[0]!.body).toBe('precious');
});

it('reopening later the same day starts a new page, focused again', async () => {
  await type('morning');
  await leaveApp();
  await wait(31 * 60_000);
  await returnToApp();
  expect(input().props).toMatchObject({ autoFocus: true, placeholder: 'begin when ready.' });
  await type('later');
  await wait(500);
  expect(rows().map((r) => r.body)).toEqual(['morning', 'later']);
});
