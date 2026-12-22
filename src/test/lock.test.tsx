import { BackHandler, Keyboard } from 'react-native';

import { loadSettings } from '@/settings/repo';

import {
  answerPrompt,
  back,
  control,
  enterPin,
  exec,
  focusInput,
  input,
  inputBehindLock,
  leaveApp,
  mockPhone,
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
  windowFocus,
} from './app';

const PIN = '271828';
const MINUTE = 60_000;

beforeEach(() => setUpApp(new Date(2026, 11, 22, 9, 30)));
afterEach(tearDownApp);

const settings = () => loadSettings(testDb());
const isLocked = () => visibleText().includes('your journal is resting.');

const turnOn = async () => {
  await press('settings');
  await press('lock ensō');
  await enterPin(PIN);
  await enterPin(PIN);
};
/** The app with its lock on, on today's page. */
const openWithLock = async () => {
  await openApp();
  await turnOn();
  await press('back');
};

describe('turning it on', () => {
  beforeEach(() => openApp());

  it('asks for six digits twice, then opens with them', async () => {
    await turnOn();
    expect(settings().lockEnabled).toBe(true);
    expect(visibleText()).toContain('change the pin');
    await restartApp();
    expect(isLocked()).toBe(true);
    await enterPin(PIN);
    expect(input().props.placeholder).toBe('begin when ready.');
  });

  it('starts again when the two are different, and says what forgetting costs', async () => {
    await press('settings');
    await press('lock ensō');
    expect(visibleText()).toContain('erases the journal');
    await enterPin(PIN);
    await enterPin('111111');
    expect(visibleText()).toContain('those two were different');
    expect(settings().lockEnabled).toBe(false);
  });

  it('stays off if the PIN cannot be kept', async () => {
    mockPhone.secretsBroken = true;
    await turnOn();
    expect(visibleText()).toContain('couldn’t be kept');
    expect(settings().lockEnabled).toBe(false);
  });

  it('erase takes back a digit', async () => {
    await press('settings');
    await press('lock ensō');
    await enterPin('27183');
    await press('erase');
    await enterPin('28');
    await enterPin(PIN);
    expect(settings().lockEnabled).toBe(true);
  });
});

describe('while locked', () => {
  it('shows and loads nothing of the journal at the start', async () => {
    await openWithLock();
    await type('secret');
    await wait(500);
    await restartApp();
    expect(isLocked()).toBe(true);
    expect(visibleText()).not.toContain('secret');
    expect(() => input()).toThrow();
    await enterPin(PIN);
    expect(pageText()).toBe('secret');
  });

  it('a link into the app waits behind it', async () => {
    await openWithLock();
    await type('secret');
    await wait(500);
    await restartApp('/day/2026-12-22');
    expect(isLocked()).toBe(true);
    expect(visibleText()).not.toContain('secret');
    await enterPin(PIN);
    expect(visibleText()).toContain('secret');
  });

  it('locks after a minute away, with everything typed already saved', async () => {
    await openWithLock();
    await type('half a thou');
    const page = input();
    await leaveApp();
    expect(rows()[0]!.body).toBe('half a thou');
    expect(visibleText()).toBe(''); // a blank page, before it is known whether to lock
    await wait(MINUTE);
    await returnToApp();
    expect(isLocked()).toBe(true);
    await enterPin(PIN);
    expect(input()).toBe(page); // never closed, so its text and cursor are as they were
  });

  it('a shorter absence, such as sharing an export, does not lock', async () => {
    await openWithLock();
    await leaveApp();
    await wait(MINUTE - 1000);
    await returnToApp();
    expect(input().props.placeholder).toBe('begin when ready.');
  });

  it('keeps words that could not be saved before it locked', async () => {
    await openWithLock();
    exec("CREATE TRIGGER broken BEFORE INSERT ON entries BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await type('precious');
    const page = input();
    await leaveApp();
    await wait(2 * MINUTE);
    await returnToApp();
    expect(isLocked()).toBe(true);
    exec('DROP TRIGGER broken');
    await enterPin(PIN);
    expect(input()).toBe(page);
    await wait(2000);
    expect(rows()[0]!.body).toBe('precious');
  });

  it('the keyboard waits for the lock to open, even when a new page starts behind it', async () => {
    await openWithLock();
    await type('morning');
    await leaveApp();
    await wait(31 * MINUTE);
    focusInput.mockClear();
    jest.mocked(Keyboard.dismiss).mockClear();
    await returnToApp();
    await windowFocus();
    expect(isLocked()).toBe(true);
    expect(Keyboard.dismiss).toHaveBeenCalled();
    expect(focusInput).not.toHaveBeenCalled();
    // Android acts on autoFocus only when the page first appears, which was just now.
    expect(inputBehindLock().props).toMatchObject({ autoFocus: false, defaultValue: '' });
    await enterPin(PIN);
    expect(focusInput).toHaveBeenCalled();
    expect(pageText()).toBe('');
  });

  it('the back button leaves the app rather than moving behind the lock', async () => {
    const exit = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
    await openWithLock();
    await press('journal');
    await leaveApp();
    await wait(MINUTE);
    await returnToApp();
    await back();
    expect(exit).toHaveBeenCalled();
    await enterPin(PIN);
    expect(visibleText()).toContain('nothing here yet');
  });
});

describe('wrong tries', () => {
  beforeEach(async () => {
    await openWithLock();
    await restartApp();
  });

  it('five wrong tries mean a wait, which closing the app does not shorten', async () => {
    for (let i = 0; i < 4; i++) await enterPin('000000');
    expect(visibleText()).toContain('that’s not the pin.');
    await enterPin('000000');
    expect(visibleText()).toContain('wait 30 seconds');
    await enterPin(PIN);
    expect(isLocked()).toBe(true);

    await restartApp();
    expect(visibleText()).toContain('wait 30 seconds');
    await wait(30_000);
    expect(visibleText()).not.toContain('wait');
    await enterPin(PIN);
    expect(isLocked()).toBe(false);
  });

  it('says plainly what a forgotten PIN means', async () => {
    await press('forgot the pin');
    expect(visibleText()).toContain('erases the journal');
  });

  it('stays locked when the PIN itself is lost, and says why', async () => {
    mockPhone.secrets.clear();
    await enterPin(PIN);
    expect(isLocked()).toBe(true);
    expect(visibleText()).toContain('can’t read its pin');
  });

  it('stays locked when storage fails', async () => {
    mockPhone.secretsBroken = true;
    await enterPin(PIN);
    expect(isLocked()).toBe(true);
    expect(visibleText()).toContain('couldn’t be checked');
  });
});

describe('fingerprint or face', () => {
  beforeEach(async () => {
    mockPhone.enrolled = true;
    await openWithLock();
    await restartApp();
  });

  it('asks at once and opens', async () => {
    expect(mockPhone.prompts).toBe(1);
    await answerPrompt(true);
    expect(isLocked()).toBe(false);
  });

  it('refused, leaves the PIN and a way to ask again', async () => {
    await answerPrompt(false);
    expect(isLocked()).toBe(true);
    expect(mockPhone.prompts).toBe(1);
    await press('use fingerprint or face');
    await answerPrompt(true);
    expect(isLocked()).toBe(false);
  });

  it('refusing a prompt that sent the app away does not bring it straight back', async () => {
    await leaveApp();
    await answerPrompt(false);
    await returnToApp();
    expect(mockPhone.prompts).toBe(1);

    await leaveApp();
    await returnToApp();
    expect(mockPhone.prompts).toBe(2); // really coming back does
  });

  it('opening the lock never answers the question underneath it', async () => {
    await answerPrompt(true);
    await press('settings');
    await press('lock ensō'); // to turn it off: asks who is there
    await answerPrompt(false);
    await leaveApp();
    await wait(MINUTE);
    const before = mockPhone.prompts;
    await returnToApp();
    expect(mockPhone.prompts).toBe(before + 1); // only the lock asks
    await answerPrompt(true);
    expect(settings().lockEnabled).toBe(true);
    expect(visibleText()).toContain('first, is it you?');
  });

  it('can be turned off, leaving only the PIN', async () => {
    await answerPrompt(true);
    await press('settings');
    await press('fingerprint or face');
    await restartApp();
    expect(mockPhone.prompt).toBeNull();
    expect(control('use fingerprint or face')).toBeUndefined();
    await enterPin(PIN);
    expect(isLocked()).toBe(false);
  });
});

describe('changing it', () => {
  beforeEach(() => openWithLock());

  it('asks who is there before turning off', async () => {
    await press('settings');
    await press('lock ensō');
    await enterPin('000000');
    expect(settings().lockEnabled).toBe(true);
    await enterPin(PIN);
    expect(settings().lockEnabled).toBe(false);
    expect(mockPhone.secrets.size).toBe(0);
    expect(visibleText()).toContain('settings');
    await restartApp();
    expect(isLocked()).toBe(false);
  });

  it('asks who is there before a new PIN', async () => {
    await press('settings');
    await press('change the pin');
    expect(visibleText()).toContain('first, is it you?');
    await enterPin(PIN);
    await enterPin('314159');
    await enterPin('314159');
    await restartApp();
    await enterPin(PIN);
    expect(isLocked()).toBe(true);
    await enterPin('314159');
    expect(isLocked()).toBe(false);
  });

  it('locks at once when asked to', async () => {
    await press('settings');
    await press('at once');
    await leaveApp();
    await returnToApp();
    expect(isLocked()).toBe(true);
  });
});

describe('recent apps', () => {
  it('hides the pages, lock or no lock; only a dev build can allow pictures', async () => {
    await openApp();
    expect(mockPhone.secure).toBe(true);
    await press('settings');
    await press('allow screenshots (dev only)');
    expect(mockPhone.secure).toBe(false);
  });
});
