/**
 * Test-only: runs the whole app (the real routes in src/app, the real router and
 * a real database) and offers the few things a person can do with it. Only native
 * modules are faked. test-renderer ships with jest-expo.
 */
import { ExpoRoot } from 'expo-router';
import { inMemoryContext } from 'expo-router/build/testing-library/context-stubs';
import { act } from 'react';
import { AppState, BackHandler, Keyboard, TextInput } from 'react-native';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import * as _layout from '@/app/_layout';
import * as day from '@/app/day/[day]';
import * as entry from '@/app/entry/[id]';
import * as exportRoute from '@/app/export';
import * as index from '@/app/index';
import * as journal from '@/app/journal';
import * as leaves from '@/app/leaves';
import { runMigrations } from '@/db/migrate';
import { entries, type EntryRow } from '@/db/schema';
import type { EnsoDb } from '@/db/types';

import { openTestDatabase, type TestDatabase } from './nodeSqlite';

// Jest only lets a mock use names that start with "mock".
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb();
  },
}));
jest.mock('expo-crypto', () => {
  const { randomBytes } = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  return { getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)) };
});

// -- Files, sharing and the clipboard ----------------------------------------

/** What other apps could get hold of, and what was done with it. */
export const mockOutside = {
  files: new Map<string, string>(),
  shared: [] as { name: string; text: string; mimeType?: string }[],
  clipboard: null as string | null,
  /** Makes the next write fail, as a full disk would. */
  diskFull: false,
};
jest.mock('expo-file-system', () => {
  const join = (parts: (string | { uri: string })[]) => parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    get exists() {
      return [...mockOutside.files.keys()].some((path) => path.startsWith(this.uri));
    }
    create() {}
    delete() {
      for (const path of mockOutside.files.keys()) if (path.startsWith(this.uri)) mockOutside.files.delete(path);
    }
  }
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    create() {
      mockOutside.files.set(this.uri, '');
    }
    // Like the real one, it finishes later, not at once.
    async write(text: string) {
      await Promise.resolve();
      if (mockOutside.diskFull) throw new Error('ENOSPC');
      mockOutside.files.set(this.uri, text);
    }
  }
  return { Directory, File, Paths: { cache: new Directory('file:///cache') } };
});
jest.mock('expo-sharing', () => ({
  shareAsync: async (uri: string, options: { mimeType?: string }) => {
    mockOutside.shared.push({ name: uri.split('/').at(-1)!, text: mockOutside.files.get(uri)!, mimeType: options.mimeType });
  },
}));
jest.mock('expo-clipboard', () => ({
  setStringAsync: async (text: string, options: { android?: { isSensitive?: boolean } }) => {
    if (!options.android?.isSensitive) throw new Error('the journal must be marked sensitive');
    mockOutside.clipboard = text;
    return true;
  },
}));

/** The phone's light or dark setting. React Native's own Jest stand-in never changes. */
const mockScheme = {
  value: 'light',
  listeners: new Set<() => void>(),
  subscribe: (listener: () => void) => {
    mockScheme.listeners.add(listener);
    return () => mockScheme.listeners.delete(listener);
  },
  get: () => mockScheme.value,
};
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  const useColorScheme = () => useSyncExternalStore(mockScheme.subscribe, mockScheme.get);
  return { __esModule: true, default: useColorScheme };
});
export const setPhoneTheme = (value: 'light' | 'dark') =>
  act(async () => {
    mockScheme.value = value;
    mockScheme.listeners.forEach((listener) => listener());
  });

let t: TestDatabase | undefined;
let root: Root | undefined;

function mockDb(): EnsoDb {
  return t!.db;
}
export const testDb = mockDb;
export const exec = (sql: string) => t!.raw.exec(sql);
export const rows = (): EntryRow[] => t!.db.select().from(entries).orderBy(entries.id).all();

// -- Native events ----------------------------------------------------------

type Handler = (arg?: unknown) => unknown;
const handlers = new Map<string, Set<Handler>>();
const listen = (source: string) => (event: string, handler: Handler) => {
  const key = `${source}:${event}`;
  if (!handlers.has(key)) handlers.set(key, new Set());
  handlers.get(key)!.add(handler);
  return { remove: () => handlers.get(key)?.delete(handler) };
};
const emit = (key: string, arg?: unknown) => act(async () => [...(handlers.get(key) ?? [])].forEach((h) => h(arg)));

export const hideKeyboard = () => emit('keyboard:keyboardDidHide');
export const windowBlur = () => emit('app:blur');
export const leaveApp = () => emit('app:change', 'background');
export const returnToApp = async () => {
  await emit('app:change', 'active');
  await emit('app:focus');
};
/** The system back button: the most recent handler that wants it gets it. */
export const back = () =>
  act(async () => {
    for (const handler of [...(handlers.get('back:hardwareBackPress') ?? [])].reverse()) if (handler()) return;
  });

/** React Native's Jest stand-in for TextInput has no setSelection. */
export const setSelection = jest.fn();
Object.assign((TextInput as unknown as { prototype: object }).prototype, { setSelection });

// -- Life cycle -------------------------------------------------------------

const context = inMemoryContext({
  _layout,
  index,
  export: exportRoute,
  journal,
  leaves,
  'day/[day]': day,
  'entry/[id]': entry,
});
process.env.EXPO_ROUTER_IMPORT_MODE = 'sync';

export async function openApp(): Promise<void> {
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => root!.render(<ExpoRoot context={context} location="/" />));
  await act(async () => jest.advanceTimersByTime(0));
}

/**
 * Closes the app and opens it again with nothing in memory. Being killed without
 * any warning is covered in EntrySession.test.ts.
 */
export async function restartApp(): Promise<void> {
  await act(async () => root!.unmount());
  handlers.clear();
  await openApp();
}

export async function setUpApp(now: Date): Promise<void> {
  t = openTestDatabase();
  await runMigrations(t.db);
  handlers.clear();
  mockScheme.value = 'light';
  Object.assign(mockOutside, { shared: [], clipboard: null, diskFull: false });
  mockOutside.files.clear();
  setSelection.mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(listen('app') as never);
  jest.spyOn(Keyboard, 'addListener').mockImplementation(listen('keyboard') as never);
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(listen('back') as never);
  jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  jest.useFakeTimers({ now });
}

export async function tearDownApp(): Promise<void> {
  await act(async () => root?.unmount());
  jest.useRealTimers();
  jest.restoreAllMocks();
  t?.dispose();
}

// -- What a person sees -----------------------------------------------------

const textOf = (i: TestInstance): string => i.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const isHidden = (i: TestInstance) => i.props.importantForAccessibility === 'no-hide-descendants';
const reachable = (i: TestInstance | null): boolean => i === null || (!isHidden(i) && reachable(i.parent));

/** The screen on top; the ones below stay mounted, as on a phone. */
function screen(): TestInstance {
  const screens = root!.container.queryAll((i) => i.type === 'RNSScreen' || i.type === 'RNSScreenContentWrapper', { includeSelf: false });
  return screens.at(-1) ?? root!.container;
}

export const visibleText = () => textOf(screen());

export const input = (): TestInstance => {
  const found = screen().queryAll((i) => typeof i.props.onChangeText === 'function');
  expect(found).toHaveLength(1);
  return found[0]!;
};
export const pageText = () => input().props.defaultValue as string;

/** Something to press, by its label or, failing that, its whole text. */
export const control = (name: string | RegExp): TestInstance | undefined =>
  screen().queryAll((i) => {
    if (typeof i.props.onClick !== 'function' || i.props.accessible === false || !reachable(i)) return false;
    const label = (i.props.accessibilityLabel as string | undefined) ?? textOf(i);
    return typeof name === 'string' ? label === name : name.test(label);
  })[0];

export const press = async (name: string | RegExp) => {
  const target = control(name);
  if (!target) throw new Error(`nothing to press called ${String(name)} in: ${visibleText()}`);
  await act(async () => target.props.onClick({ stopPropagation() {}, nativeEvent: {} }));
  await act(async () => jest.advanceTimersByTime(0));
};
/** Touching without lifting, for controls that act on the way down. */
export const touch = (name: string) =>
  act(async () => control(name)!.props.onResponderGrant({ persist() {}, nativeEvent: {}, currentTarget: { measure() {} } }));
export const type = (text: string) => act(async () => input().props.onChangeText(text));
export const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** Runs something against the database or settings while the app is open. */
export const meanwhile = (f: () => void) => act(async () => f());
