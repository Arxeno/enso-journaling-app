/**
 * S1: when the journal is hidden. Plain TypeScript with no React, like EntrySession.
 *
 * - open: the app is in use.
 * - covered: the app was left. A blank page hides the writing until it is known
 *   whether to lock, so nothing shows for a moment on return.
 * - locked: only a fingerprint, face or PIN opens it.
 */
export type LockStatus = 'open' | 'covered' | 'locked';

export interface LockConfig {
  enabled: boolean;
  afterSeconds: number;
}

/**
 * On some phones the fingerprint prompt itself makes the app leave and come back.
 * Being let in and returning this soon must not lock again, even set to "at once".
 */
const JUST_LET_IN_MS = 2000;

export class LockState {
  private config: LockConfig;
  private status: LockStatus;
  private leftAt: number | null = null;
  private letInWhileAway = false;
  private readonly listeners = new Set<() => void>();

  constructor(
    config: LockConfig,
    private readonly now: () => number,
  ) {
    this.config = config;
    this.status = config.enabled ? 'locked' : 'open';
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly get = (): LockStatus => this.status;

  /** The settings changed. Turning the lock on doesn't shut out the person doing it. */
  configure(config: LockConfig): void {
    this.config = config;
  }

  left(): void {
    this.leftAt ??= this.now();
    if (this.config.enabled && this.status === 'open') this.set('covered');
  }

  returned(): void {
    const away = this.leftAt === null ? 0 : this.now() - this.leftAt;
    const allowed = Math.max(this.config.afterSeconds * 1000, this.letInWhileAway ? JUST_LET_IN_MS : 0);
    this.leftAt = null;
    this.letInWhileAway = false;
    if (this.status !== 'covered') return;
    // Less than no time away means the clock was changed; don't trust it.
    this.set(!this.config.enabled || (away >= 0 && away < allowed) ? 'open' : 'locked');
  }

  /** The owner has shown who they are. */
  letIn(): void {
    if (this.leftAt === null) {
      this.set('open');
      return;
    }
    this.leftAt = this.now();
    this.letInWhileAway = true;
    this.set('covered');
  }

  private set(status: LockStatus): void {
    if (status === this.status) return;
    this.status = status;
    for (const listener of [...this.listeners]) listener();
  }
}
