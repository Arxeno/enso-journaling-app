/**
 * S1: the lock's PIN. Plain TypeScript, so the rules can be tested without a phone.
 *
 * Only a salted hash is kept, in storage encrypted with a key Android's Keystore
 * holds. That key is the real protection: six digits have just a million
 * possibilities, so no hash alone could hide them from someone who had the file.
 *
 * Every try is written down before it is checked, so closing the app in the middle
 * never earns a free one. Waits follow the phone's clock: moving it forward ends
 * one early, moving it back never makes one longer.
 */
export const PIN_LENGTH = 6;
export const FREE_TRIES = 5;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
/** The wait after the fifth wrong try, the sixth, and so on. The last one repeats. */
const WAITS_MS = [30 * SECOND, MINUTE, 5 * MINUTE, 15 * MINUTE, 60 * MINUTE];

const PIN_KEY = 'enso.lock.pin';
const TRIES_KEY = 'enso.lock.tries';

export interface PinVaultDeps {
  /** Encrypted storage. Reads give null for something that isn't there. */
  store: {
    get: (key: string) => Promise<string | null>;
    set: (key: string, value: string) => Promise<void>;
    remove: (key: string) => Promise<void>;
  };
  sha256: (text: string) => Promise<string>;
  /** A new random salt, as text. */
  newSalt: () => string;
  now: () => number;
}

export type PinCheck =
  | { result: 'right' }
  /** `waitMs` is 0 while there are free tries left. */
  | { result: 'wrong'; waitMs: number }
  /** Too soon after a wrong try. The PIN was not looked at. */
  | { result: 'wait'; waitMs: number }
  /** The lock is on but its PIN can't be read, as after Android loses the key. */
  | { result: 'missing' };

export function waitAfter(wrongTries: number): number {
  if (wrongTries < FREE_TRIES) return 0;
  return WAITS_MS[Math.min(wrongTries - FREE_TRIES, WAITS_MS.length - 1)]!;
}

interface Tries {
  wrong: number;
  /** When the last one was made. */
  at: number;
}

export class PinVault {
  constructor(private readonly deps: PinVaultDeps) {}

  /** Replaces the PIN. Throws unless it can be read back, so a lock never starts without its key. */
  async setPin(pin: string): Promise<void> {
    if (!/^\d+$/.test(pin) || pin.length !== PIN_LENGTH) throw new Error(`a pin is ${PIN_LENGTH} digits`);
    const { store, newSalt } = this.deps;
    const salt = newSalt();
    await store.set(PIN_KEY, JSON.stringify({ salt, hash: await this.hash(salt, pin) }));
    if (!(await this.matches(pin))) throw new Error('the pin was not kept');
    await this.forgive();
  }

  async removePin(): Promise<void> {
    await this.deps.store.remove(PIN_KEY);
    await this.forgive();
  }

  async check(pin: string): Promise<PinCheck> {
    const tries = await this.tries();
    const waitMs = this.remaining(tries);
    if (waitMs > 0) return { result: 'wait', waitMs };

    const wrong = tries.wrong + 1;
    await this.writeTries({ wrong, at: this.deps.now() });
    const right = await this.matches(pin);
    if (right === null) return { result: 'missing' };
    if (!right) return { result: 'wrong', waitMs: waitAfter(wrong) };
    await this.forgive().catch(() => {}); // the PIN was right all the same
    return { result: 'right' };
  }

  /** How long until another try is allowed. 0 means now. */
  async waitMs(): Promise<number> {
    return this.remaining(await this.tries());
  }

  /** Forgets wrong tries, once the owner has shown who they are. */
  async forgive(): Promise<void> {
    await this.deps.store.remove(TRIES_KEY);
  }

  private hash(salt: string, pin: string): Promise<string> {
    return this.deps.sha256(`${salt}:${pin}`);
  }

  /** null if there is no PIN to compare with. */
  private async matches(pin: string): Promise<boolean | null> {
    const kept = parse(await this.deps.store.get(PIN_KEY));
    if (typeof kept?.salt !== 'string' || typeof kept.hash !== 'string') return null;
    return (await this.hash(kept.salt, pin)) === kept.hash;
  }

  private async tries(): Promise<Tries> {
    const kept = parse(await this.deps.store.get(TRIES_KEY));
    if (typeof kept?.wrong !== 'number' || typeof kept.at !== 'number') return { wrong: 0, at: 0 };
    const tries = { wrong: kept.wrong, at: kept.at };
    const now = this.deps.now();
    if (tries.at > now) {
      // The clock went back. Start this wait again from here, rather than wait for it to catch up.
      tries.at = now;
      await this.writeTries(tries);
    }
    return tries;
  }

  private remaining({ wrong, at }: Tries): number {
    return Math.max(0, at + waitAfter(wrong) - this.deps.now());
  }

  private writeTries(tries: Tries): Promise<void> {
    return this.deps.store.set(TRIES_KEY, JSON.stringify(tries));
  }
}

function parse(text: string | null): Record<string, unknown> | null {
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' ? (value as Record<string, unknown> | null) : null;
  } catch {
    return null;
  }
}
