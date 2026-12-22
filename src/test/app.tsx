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
import * as archive from '@/app/archive';
import * as day from '@/app/day/[day]';
import * as entry from '@/app/entry/[id]';
import * as erase from '@/app/erase';
import * as exportRoute from '@/app/export';
import * as index from '@/app/index';
import * as journal from '@/app/journal';
import * as leaves from '@/app/leaves';
import * as pin from '@/app/pin';
import * as restore from '@/app/restore';
import * as search from '@/app/search';
import * as settingsRoute from '@/app/settings';
import * as stones from '@/app/stones';
import { runMigrations } from '@/db/migrate';
import { entries, type EntryRow } from '@/db/schema';
import type { EnsoDb } from '@/db/types';
import { saveSetting } from '@/settings/repo';

import { openTestDatabase, type TestDatabase } from './nodeSqlite';

// Jest only lets a mock use names that start with "mock".
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb();
  },
}));
jest.mock('expo-crypto', () => {
  const { createHash, randomBytes } = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  return {
    getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)),
    CryptoDigestAlgorithm: { SHA256: 'sha256' },
    digestStringAsync: async (algorithm: string, text: string) => createHash(algorithm).update(text).digest('hex'),
  };
});

// -- The lock ----------------------------------------------------------------

/** What the phone knows about its owner. */
export const mockPhone = {
  /** Encrypted storage. It outlives the app being closed. */
  secrets: new Map<string, string>(),
  /** Makes encrypted storage fail. */
  secretsBroken: false,
  /** A fingerprint or face is set up. */
  enrolled: false,
  /** The fingerprint prompt on screen: call it with whether the owner was recognised. */
  prompt: null as ((recognised: boolean) => void) | null,
  prompts: 0,
  /** Soft taps felt. */
  taps: 0,
  woodTaps: 0,
  /** The colours fresh words dry between. */
  ink: null as [string, string] | null,
  /** The line height given to each page that started empty. */
  spacedLines: [] as number[],
  /** When Android will remind, in minutes past midnight. */
  reminder: null as number | null,
  allowsNotifications: true,
  /** FLAG_SECURE. */
  secure: false,
};
jest.mock('expo-secure-store', () => {
  const check = () => {
    if (mockPhone.secretsBroken) throw new Error('keystore');
  };
  return {
    getItemAsync: async (key: string) => (check(), mockPhone.secrets.get(key) ?? null),
    setItemAsync: async (key: string, value: string) => (check(), void mockPhone.secrets.set(key, value)),
    deleteItemAsync: async (key: string) => (check(), void mockPhone.secrets.delete(key)),
  };
});
jest.mock('expo-local-authentication', () => ({
  isEnrolledAsync: async () => mockPhone.enrolled,
  authenticateAsync: (options: { disableDeviceFallback?: boolean }) => {
    if (!options.disableDeviceFallback) throw new Error("the phone's own PIN must not open the journal");
    mockPhone.prompts += 1;
    return new Promise((resolve) => {
      mockPhone.prompt = (success) => {
        mockPhone.prompt = null;
        resolve({ success });
      };
    });
  },
}));
jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: async () => void (mockPhone.secure = true),
  allowScreenCaptureAsync: async () => void (mockPhone.secure = false),
}));
// app.config.ts isn't read in tests; this is what it gives a dev build.
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0', extra: { devBuild: true } } } }));
/** Answers the fingerprint prompt. */
export const answerPrompt = (recognised: boolean) => act(async () => mockPhone.prompt!(recognised));
export const enterPin = async (pin: string) => {
  for (const digit of pin) await press(digit);
  await wait(0);
};

// -- Files, sharing and the clipboard ----------------------------------------

/** What other apps could get hold of, and what was done with it. */
export const mockOutside = {
  files: new Map<string, string | Uint8Array>(),
  shared: [] as { name: string; text: string; mimeType?: string }[],
  /** The folder that will be chosen for an archive; null backs out of choosing. */
  folder: 'content://documents' as string | null,
  /** Writing to that folder quietly loses the end, as a failing card would. */
  folderCutsShort: false,
  /** The file that will be chosen to bring back; null backs out. */
  chosen: null as { name: string; bytes: Uint8Array } | null,
  clipboard: null as string | null,
  /** Makes the next write fail, as a full disk would. */
  diskFull: false,
};
jest.mock('expo-file-system', () => {
  const join = (parts: (string | { uri: string })[]) => parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
  class Directory {
    static async pickDirectoryAsync() {
      if (mockOutside.folder === null) throw new Error('The file picker was cancelled by the user');
      return new Directory(mockOutside.folder);
    }
    createFile(name: string) {
      const file = new File(this, name);
      file.create();
      return file;
    }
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
    async bytes() {
      return mockOutside.files.get(this.uri) as Uint8Array;
    }
    get size() {
      return mockOutside.files.get(this.uri)!.length;
    }
    delete() {
      mockOutside.files.delete(this.uri);
    }
    async write(text: string | Uint8Array) {
      await Promise.resolve();
      if (mockOutside.diskFull) throw new Error('ENOSPC');
      const cut = mockOutside.folderCutsShort && this.uri.startsWith('content:');
      mockOutside.files.set(this.uri, cut ? text.slice(0, -1) : text);
    }
  }
  return { Directory, File, Paths: { cache: new Directory('file:///cache') } };
});
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: async () => {
    if (!mockOutside.chosen) return { canceled: true, assets: null };
    const { name, bytes } = mockOutside.chosen;
    const uri = `file:///cache/DocumentPicker/${name}`;
    mockOutside.files.set(uri, bytes);
    return { canceled: false, assets: [{ name, uri }] };
  },
}));
jest.mock('@/device/enso', () => ({
  dryInk: (_: unknown, fresh: string, dry: string, millis: number) => void (mockPhone.ink = millis > 0 ? [fresh, dry] : null),
  spaceLines: (_: unknown, lineHeight: number) => void mockPhone.spacedLines.push(lineHeight),
  woodTap: () => void (mockPhone.woodTaps += 1),
  setReminder: (minutes: number | null) => void (mockPhone.reminder = minutes),
  mayNotify: async () => mockPhone.allowsNotifications,
}));
jest.mock('expo-haptics', () => ({
  AndroidHaptics: { Context_Click: 'context-click' },
  performAndroidHapticsAsync: async () => void (mockPhone.taps += 1),
}));
jest.mock('expo-sharing', () => ({
  shareAsync: async (uri: string, options: { mimeType?: string }) => {
    mockOutside.shared.push({ name: uri.split('/').at(-1)!, text: mockOutside.files.get(uri) as string, mimeType: options.mimeType });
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
export const windowFocus = () => emit('app:focus');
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
/** Asking for the keyboard, other than by autoFocus. */
export const focusInput = jest.fn();
Object.assign((TextInput as unknown as { prototype: object }).prototype, { setSelection, focus: focusInput, blur() {} });

// -- Life cycle -------------------------------------------------------------

const context = inMemoryContext({
  _layout,
  archive,
  erase,
  index,
  export: exportRoute,
  journal,
  leaves,
  pin,
  restore,
  search,
  settings: settingsRoute,
  stones,
  'day/[day]': day,
  'entry/[id]': entry,
});
process.env.EXPO_ROUTER_IMPORT_MODE = 'sync';

/** `location` is the link that opened it. */
export async function openApp(location = '/'): Promise<void> {
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => root!.render(<ExpoRoot context={context} location={location} />));
  await act(async () => jest.advanceTimersByTime(0));
}

/**
 * Closes the app and opens it again with nothing in memory. Being killed without
 * any warning is covered in EntrySession.test.ts.
 */
export async function restartApp(location = '/'): Promise<void> {
  await act(async () => root!.unmount());
  handlers.clear();
  await openApp(location);
}

/** Past the first launch, unless told otherwise. */
export async function setUpApp(now: Date, { onboarded = true } = {}): Promise<void> {
  t = openTestDatabase();
  await runMigrations(t.db);
  if (onboarded) saveSetting(t.db, 'onboarded', true);
  handlers.clear();
  mockScheme.value = 'light';
  Object.assign(mockOutside, { shared: [], clipboard: null, diskFull: false, folder: 'content://documents', folderCutsShort: false, chosen: null });
  mockOutside.files.clear();
  Object.assign(mockPhone, { secretsBroken: false, enrolled: false, prompt: null, prompts: 0, taps: 0, woodTaps: 0, ink: null, spacedLines: [], reminder: null, allowsNotifications: true, secure: false });
  mockPhone.secrets.clear();
  setSelection.mockClear();
  focusInput.mockClear();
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

/** The screen on top; the ones below stay mounted, as on a phone. The lock covers them all. */
function screen(): TestInstance {
  const cover = root!.container.queryAll((i) => i.props.testID === 'cover')[0];
  if (cover) return cover;
  const screens = root!.container.queryAll((i) => i.type === 'RNSScreen' || i.type === 'RNSScreenContentWrapper', { includeSelf: false });
  return screens.at(-1) ?? root!.container;
}

export const visibleText = () => textOf(screen());

export const input = (): TestInstance => {
  const found = screen().queryAll((i) => typeof i.props.onChangeText === 'function');
  expect(found).toHaveLength(1);
  return found[0]!;
};
/** The page underneath the lock, where nobody can reach it. */
export const inputBehindLock = (): TestInstance => root!.container.queryAll((i) => typeof i.props.onChangeText === 'function')[0]!;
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
/** Types into a field by its label, on screens with more than one. */
export const fill = (label: string, text: string) =>
  act(async () => screen().queryAll((i) => i.props.accessibilityLabel === label && typeof i.props.onChangeText === 'function')[0]!.props.onChangeText(text));
export const type = (text: string) => act(async () => input().props.onChangeText(text));
export const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** Runs something against the database or settings while the app is open. */
export const meanwhile = (f: () => void) => act(async () => f());
