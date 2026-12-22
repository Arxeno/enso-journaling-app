import { createHash } from 'node:crypto';

import { LockState } from './LockState';
import { FREE_TRIES, PinVault, waitAfter } from './PinVault';

const START = 1_800_000_000_000;

describe('PinVault', () => {
  let now: number;
  let kept: Map<string, string>;
  let salts: number;
  /** A new one over the same storage is the app being closed and opened again. */
  const open = (store = {}) =>
    new PinVault({
      store: {
        get: async (key) => kept.get(key) ?? null,
        set: async (key, value) => void kept.set(key, value),
        remove: async (key) => void kept.delete(key),
        ...store,
      },
      sha256: async (text) => createHash('sha256').update(text).digest('hex'),
      newSalt: () => `salt${++salts}`,
      now: () => now,
    });
  const failTimes = async (n: number) => {
    for (let i = 0; i < n; i++) {
      now += await open().waitMs();
      expect(await open().check('000000')).toMatchObject({ result: 'wrong' });
    }
  };

  beforeEach(async () => {
    now = START;
    kept = new Map();
    salts = 0;
    await open().setPin('271828');
  });

  it('knows the right PIN from a wrong one', async () => {
    expect(await open().check('271828')).toEqual({ result: 'right' });
    expect(await open().check('271829')).toEqual({ result: 'wrong', waitMs: 0 });
  });

  it('keeps only a salted hash, different each time', async () => {
    const first = [...kept.values()].join();
    expect(first).not.toContain('271828');
    await open().setPin('271828');
    expect([...kept.values()].join()).not.toBe(first);
  });

  it.each(['', '12345', '1234567', '12345a', '12345\n'])('refuses %j as a PIN', async (pin) => {
    await expect(open().setPin(pin)).rejects.toThrow();
    expect(await open().check('271828')).toEqual({ result: 'right' });
  });

  it('will not claim to have a PIN that storage dropped', async () => {
    kept.clear();
    await expect(open({ set: async () => {} }).setPin('111111')).rejects.toThrow();
  });

  it('waits longer and longer from the fifth wrong try, up to an hour', () => {
    expect([1, 4, 5, 6, 7, 8, 9, 50].map(waitAfter)).toEqual([0, 0, 30_000, 60_000, 300_000, 900_000, 3_600_000, 3_600_000]);
  });

  it('refuses even the right PIN during a wait, also after a restart, and takes it afterwards', async () => {
    await failTimes(FREE_TRIES);
    now += 29_999;
    expect(await open().check('271828')).toEqual({ result: 'wait', waitMs: 1 });
    now += 1;
    expect(await open().check('271828')).toEqual({ result: 'right' });
    expect(await open().check('000000')).toEqual({ result: 'wrong', waitMs: 0 }); // counting starts again
  });

  it('counts a try before checking it, so killing the app in the middle earns nothing', async () => {
    await failTimes(FREE_TRIES - 1);
    let reads = 0;
    const killed = open({
      get: async (key: string) => {
        if (++reads === 2) throw new Error('killed'); // tries were read and written, the PIN not yet
        return kept.get(key) ?? null;
      },
    });
    await expect(killed.check('000000')).rejects.toThrow();
    expect(await open().waitMs()).toBe(30_000);
  });

  it('does not check at all if the try cannot be counted', async () => {
    const full = open({ set: async () => Promise.reject(new Error('full')) });
    await expect(full.check('271828')).rejects.toThrow();
  });

  it('a clock moved back never makes a wait longer', async () => {
    await failTimes(FREE_TRIES);
    now -= 365 * 86_400_000;
    expect(await open().waitMs()).toBe(30_000);
    now += 30_000;
    expect(await open().waitMs()).toBe(0);
  });

  it('says so when the PIN is gone, rather than opening', async () => {
    kept.delete('enso.lock.pin');
    expect(await open().check('271828')).toEqual({ result: 'missing' });
    kept.set('enso.lock.pin', 'garbage');
    expect(await open().check('271828')).toEqual({ result: 'missing' });
  });
});

describe('LockState', () => {
  let now: number;
  beforeEach(() => {
    now = START;
  });
  const start = (enabled: boolean, afterSeconds = 60) => new LockState({ enabled, afterSeconds }, () => now);
  const awayFor = (lock: LockState, ms: number) => {
    lock.left();
    now += ms;
    lock.returned();
  };

  it('starts locked only when the lock is on', () => {
    expect(start(true).get()).toBe('locked');
    expect(start(false).get()).toBe('open');
  });

  it('covers the page while away, and locks after the chosen time', () => {
    const lock = start(true);
    lock.letIn();
    lock.left();
    expect(lock.get()).toBe('covered');
    now += 59_999;
    lock.returned();
    expect(lock.get()).toBe('open');
    awayFor(lock, 60_000);
    expect(lock.get()).toBe('locked');
  });

  it('coming back does not open a locked journal', () => {
    const lock = start(true);
    awayFor(lock, 10);
    expect(lock.get()).toBe('locked');
  });

  it('at once means at once', () => {
    const lock = start(true, 0);
    lock.letIn();
    awayFor(lock, 0);
    expect(lock.get()).toBe('locked');
  });

  it('locks if the clock went back', () => {
    const lock = start(true);
    lock.letIn();
    awayFor(lock, -1000);
    expect(lock.get()).toBe('locked');
  });

  it('does nothing while the lock is off', () => {
    const lock = start(false);
    lock.left();
    expect(lock.get()).toBe('open');
    now += 3_600_000;
    lock.returned();
    expect(lock.get()).toBe('open');
  });

  it('turning it on takes effect the next time the app is left', () => {
    const lock = start(false);
    lock.configure({ enabled: true, afterSeconds: 60 });
    expect(lock.get()).toBe('open');
    awayFor(lock, 60_000);
    expect(lock.get()).toBe('locked');
  });

  it('a prompt that itself sends the app away does not lock it again', () => {
    const lock = start(true, 0);
    lock.left();
    now += 5000; // looking for the right finger
    lock.letIn();
    expect(lock.get()).toBe('covered');
    now += 300;
    lock.returned();
    expect(lock.get()).toBe('open');
    awayFor(lock, 300); // but that was only for the prompt
    expect(lock.get()).toBe('locked');
  });

  it('being let in just as the app is left does not leave it open for good', () => {
    const lock = start(true);
    lock.left();
    lock.letIn();
    now += 60_000;
    lock.returned();
    expect(lock.get()).toBe('locked');
  });
});
