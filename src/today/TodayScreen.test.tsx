/**
 * The whole today page against a real database, with only native modules faked.
 * test-renderer ships with jest-expo.
 */
import { act } from 'react';
import { AppState, BackHandler, Keyboard, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import { DatabaseContext } from '@/db/DatabaseContext';
import { runMigrations } from '@/db/migrate';
import { entries } from '@/db/schema';
import { SettingsProvider, useSettings } from '@/settings/SettingsProvider';
import { openTestDatabase, type TestDatabase } from '@/test/nodeSqlite';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { motion, themes } from '@/theme/tokens';

import { TodayScreen } from './TodayScreen';

jest.mock('expo-crypto', () => {
  const { randomBytes } = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  return { getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)) };
});

type Handler = (arg?: unknown) => void;
const handlers = new Map<string, Set<Handler>>();
const listen = (prefix: string) => (event: string, handler: Handler) => {
  const key = `${prefix}:${event}`;
  if (!handlers.has(key)) handlers.set(key, new Set());
  handlers.get(key)!.add(handler);
  return { remove: () => handlers.get(key)!.delete(handler) };
};
const emit = (key: string, arg?: unknown) => act(async () => [...(handlers.get(key) ?? [])].forEach((h) => h(arg)));

/** React Native's Jest stand-in for TextInput has no setSelection. */
const setSelection = jest.fn();
Object.assign((TextInput as unknown as { prototype: object }).prototype, { setSelection });

let t: TestDatabase;
let root: Root;
let settings: ReturnType<typeof useSettings>;

function Settings() {
  const value = useSettings();
  // eslint-disable-next-line react-hooks/globals -- lets a test change a setting from outside
  settings = value;
  return null;
}

const open = async () => {
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () =>
    root.render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 30, left: 0, right: 0, bottom: 20 } }}>
        <DatabaseContext value={t.db}>
          <SettingsProvider db={t.db}>
            <ThemeProvider>
              <Settings />
              <TodayScreen />
            </ThemeProvider>
          </SettingsProvider>
        </DatabaseContext>
      </SafeAreaProvider>,
    ),
  );
};

const rows = () => t.db.select().from(entries).orderBy(entries.id).all();
const all = (match: (i: TestInstance) => boolean) => root.container.queryAll(match);
const input = () => {
  const found = all((i) => typeof i.props.onChangeText === 'function' || i.props.accessibilityLabel === "today's page");
  expect(found).toHaveLength(1);
  return found[0]!;
};
const textOf = (i: TestInstance): string => i.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
/** Whether a person could see and touch this: no hidden ancestor. */
const reachable = (i: TestInstance | null): boolean =>
  i === null || (i.props.importantForAccessibility !== 'no-hide-descendants' && reachable(i.parent));
const control = (name: string) =>
  all((i) => (i.props.accessibilityLabel === name || (i.props.accessible !== false && i.props.onClick && textOf(i) === name)) && reachable(i))[0];
const press = async (name: string) => {
  const target = control(name);
  if (!target) throw new Error(`nothing to press called "${name}"`);
  await act(async () => target.props.onClick({ stopPropagation() {}, nativeEvent: {} }));
};
const type = (text: string) =>
  act(async () => {
    const { onChange, onChangeText } = input().props;
    if (onChange) onChange({ nativeEvent: { text, eventCount: 1 } });
    else onChangeText(text);
  });
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(async () => {
  t = openTestDatabase();
  await runMigrations(t.db);
  handlers.clear();
  setSelection.mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(listen('app') as never);
  jest.spyOn(Keyboard, 'addListener').mockImplementation(listen('keyboard') as never);
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(listen('back') as never);
  jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  jest.useFakeTimers({ now: new Date(2026, 11, 22, 9, 30) });
  await open();
});

afterEach(async () => {
  await act(async () => root.unmount());
  jest.useRealTimers();
  jest.restoreAllMocks();
  t.dispose();
});

it('opens on a blank page for today, focused, with nothing to finish yet', () => {
  expect(input().props).toMatchObject({ autoFocus: true, placeholder: 'begin when ready.', multiline: true });
  expect(textOf(root.container)).toContain('tuesday, 22 december');
  expect(control('done')).toBeUndefined();
});

it('saves what is typed after a pause and shows when the entry began', async () => {
  await type('Slow morning.');
  expect(rows()).toHaveLength(0);
  await wait(500);
  expect(rows()).toMatchObject([{ body: 'Slow morning.', day: '2026-12-22', wordCount: 2 }]);
  expect(textOf(root.container)).toContain('09:30');
});

it('saves when the app is left, before any timer', async () => {
  await type('half a thou');
  await emit('app:change', 'background');
  expect(rows()[0]!.body).toBe('half a thou');
});

it('saves when the window loses focus', async () => {
  await type('half');
  await emit('app:blur');
  expect(rows()[0]!.body).toBe('half');
});

it('done keeps the entry, then turns to a blank page that waits quietly', async () => {
  await type('morning');
  await press('done');
  expect(rows()[0]!.body).toBe('morning');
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

  const edge = control('show controls')!;
  await act(async () => edge.props.onResponderGrant({ persist() {}, nativeEvent: {}, currentTarget: { measure() {} } }));
  await wait(200);
  expect(control('done')).toBeDefined();
  await wait(60_000);
  expect(control('done')).toBeDefined(); // they stay until typing starts again
});

it('controls come back when the keyboard is put away', async () => {
  await type('a');
  await wait(motion.chromeIdle);
  await emit('keyboard:keyboardDidHide');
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
  await emit('back:hardwareBackPress');
  expect(control('storm')).toBeUndefined();
  expect(handlers.get('back:hardwareBackPress')!.size).toBe(0);
});

it('a theme or text-size change mid-sentence keeps the unsaved text', async () => {
  await type('unsaved words');
  await act(async () => settings.update('theme', 'sumi'));
  expect(input().props.defaultValue ?? input().props.text).toBe('unsaved words');
  expect(JSON.stringify(input().props.style)).toContain(themes.sumi.colors.ink);
  expect(setSelection).toHaveBeenLastCalledWith(13, 13); // the cursor stays at the end
  await act(async () => settings.update('textSize', 'large'));
  expect(input().props.defaultValue ?? input().props.text).toBe('unsaved words');
});

it('reopened after being killed, carries on where the text ended', async () => {
  await type('first line');
  await wait(500);
  await act(async () => root.unmount());
  await open();
  expect(input().props.defaultValue ?? input().props.text).toBe('first line');
  expect(setSelection).toHaveBeenLastCalledWith(10, 10);
  expect(control('done')).toBeDefined();
});

it('says so when a save fails, and stops saying so once it works', async () => {
  t.raw.exec("CREATE TRIGGER broken BEFORE INSERT ON entries BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await type('precious');
  await wait(500);
  expect(textOf(root.container)).toContain('not saved yet');
  await press('done');
  await wait(motion.settle);
  expect(input().props.defaultValue ?? input().props.text).toBe('');
  expect(textOf(root.container)).toContain('not saved yet');
  t.raw.exec('DROP TRIGGER broken');
  await wait(2000);
  expect(textOf(root.container)).not.toContain('not saved yet');
  expect(rows()[0]!.body).toBe('precious');
});

it('reopening later the same day starts a new page, focused again', async () => {
  await type('morning');
  await emit('app:change', 'background');
  await wait(31 * 60_000);
  await emit('app:change', 'active');
  expect(input().props).toMatchObject({ autoFocus: true, placeholder: 'begin when ready.' });
  await type('later');
  await wait(500);
  expect(rows().map((r) => r.body)).toEqual(['morning', 'later']);
});
