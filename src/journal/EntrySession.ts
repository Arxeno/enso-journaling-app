/**
 * The page being written: autosave, when an entry starts and ends, and what
 * happens when the app is left and reopened. Plain TypeScript with no React, so
 * the "never lose text" rules can be tested against a real database.
 *
 * - An entry begins at its first keystroke (or mood), not when the page opens.
 *   Its day and time are fixed then. Blank pages are never saved.
 * - Changes are saved 500 ms after the last one, at least every 5 s during
 *   unbroken typing, and at once when the app leaves the foreground.
 * - If a save fails the text stays on the page and saving is retried.
 *
 * Given an earlier entry (`editing`), the session edits just that one: it never
 * turns to a new page, and leaves today's unfinished entry alone.
 */
import type { EntryRow } from '@/db/schema';
import type { EnsoDb } from '@/db/types';

import { dropEntry, loadEntry, loadOpenEntry, saveEntry } from './entriesRepo';
import { toMood, type Mood } from './mood';
import { canContinue, journalDay, toIsoWithOffset, type Clock } from './time';

export const SAVE_AFTER_MS = 500;
export const SAVE_AT_LEAST_EVERY_MS = 5000;
export const RETRY_SAVE_MS = 2000;

export interface EntrySessionDeps {
  db: EnsoDb;
  clock: Clock;
  /** Makes an entry id for something started at `ms`. */
  newId: (ms: number) => string;
  dayStartHour: number;
  /** An earlier entry to edit, instead of writing on today's page. */
  editing?: EntryRow;
}

/** What the screen needs to draw. It does not change on every keystroke. */
export interface SessionSnapshot {
  /** Changes when the page is replaced by another one. */
  page: number;
  /** The journal day being written on. */
  day: string;
  /** When this entry began (ISO 8601 with offset), or null on an untouched page. */
  startedAt: string | null;
  mood: Mood | null;
  /** There is something here worth keeping. */
  hasContent: boolean;
  /** The last save failed. The text is still on the page and will be retried. */
  saveFailed: boolean;
  /** This blank page follows a finished entry, rather than opening the app. */
  afterDone: boolean;
}

interface EntryIdentity {
  id: string;
  day: string;
  createdAt: string;
}

const isBlank = (text: string) => !/\S/.test(text);

export class EntrySession {
  private readonly db: EnsoDb;
  private readonly clock: Clock;
  private readonly newId: (ms: number) => string;
  private dayStartHour: number;
  private readonly editingEarlier: boolean;

  private entry: EntryIdentity | null = null;
  private body = '';
  private mood: Mood | null = null;
  private lastEdit = { ms: 0, iso: '' };

  /** The entry has a row in the database. */
  private stored = false;
  private dirty = false;
  private saveFailed = false;
  /** "Done" was tapped: the entry is finished, though its page may still be fading. */
  private finished = false;
  private inForeground = true;
  /** The entry was moved to fallen leaves from here. Nothing may write it back. */
  private fallen = false;

  private page = 0;
  private today: string;
  private afterDone = false;

  private saveSoon: ReturnType<typeof setTimeout> | undefined;
  private saveLatest: ReturnType<typeof setTimeout> | undefined;
  private readonly listeners = new Set<() => void>();
  private snapshot: SessionSnapshot;

  constructor({ db, clock, newId, dayStartHour, editing }: EntrySessionDeps) {
    this.db = db;
    this.clock = clock;
    this.newId = newId;
    this.dayStartHour = dayStartHour;
    this.today = journalDay(clock(), dayStartHour);
    this.editingEarlier = editing !== undefined;
    if (editing) this.adopt(editing);
    else this.reopenUnfinishedEntry();
    this.snapshot = this.takeSnapshot();
  }

  // -- For React's useSyncExternalStore ------------------------------------

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): SessionSnapshot => this.snapshot;

  /** The text on the page right now, saved or not. */
  getBody(): string {
    return this.body;
  }

  // -- Writing -------------------------------------------------------------

  setBody(text: string): void {
    if (text === this.body) return;
    this.body = text;
    this.edited();
  }

  setMood(mood: Mood | null): void {
    if (mood === this.mood) return;
    this.mood = mood;
    this.edited();
    this.flush();
  }

  /** Saves now if anything is unsaved. Returns false if it could not be written. */
  flush(): boolean {
    this.clearTimers();
    if (this.dirty) {
      try {
        this.write();
        this.dirty = false;
        this.saveFailed = false;
      } catch {
        this.saveFailed = true;
        this.saveSoon = setTimeout(() => this.flush(), RETRY_SAVE_MS);
      }
    }
    this.publish();
    return !this.dirty;
  }

  /**
   * "Done": saves and finishes the entry, so the next writing starts a new one.
   * The page stays as it is until turnPage(), so it can fade first. Returns false,
   * leaving the entry open, if it could not be saved.
   */
  done(): boolean {
    if (!this.entry) return false;
    this.finished = true;
    this.dirty = true;
    if (this.flush()) return true;
    this.finished = false;
    return false;
  }

  /** Replaces a finished entry's page with a blank one. */
  turnPage(): void {
    if (!this.finished) return;
    if (!this.flush()) {
      // A late change (the keyboard committing its last word) isn't on disk yet: keep the page.
      this.finished = false;
      return;
    }
    this.startBlankPage();
    this.afterDone = true;
    this.publish();
  }

  /**
   * Moves the entry to fallen leaves, with whatever is on the page saved first.
   * Returns false, changing nothing on screen, if that could not be done.
   */
  letFall(): boolean {
    if (!this.entry || !this.flush()) return false;
    try {
      dropEntry(this.db, this.entry.id, toIsoWithOffset(this.clock()));
    } catch {
      return false;
    }
    this.fallen = true;
    return true;
  }

  // -- Leaving and coming back ---------------------------------------------

  /** The app left the foreground. Timers may stop there, so later edits save at once. */
  pause(): void {
    this.inForeground = false;
    this.flush();
  }

  /**
   * The app, or this screen, came back: carry on with the entry, or start a new
   * page if it's time.
   */
  resume(): void {
    this.inForeground = true;
    this.afterDone = false;
    if (this.flush() && !this.editingEarlier) {
      this.catchUp();
      const now = this.clock();
      const { entry, lastEdit } = this;
      if (this.finished || (entry && !canContinue({ day: entry.day, lastEditMs: lastEdit.ms }, now, this.dayStartHour))) {
        this.startBlankPage();
      }
      this.today = journalDay(now, this.dayStartHour);
    }
    this.publish();
  }

  /** W6 changed in settings. Entries already begun keep their day. */
  setDayStartHour(hour: number): void {
    this.dayStartHour = hour;
    this.today = journalDay(this.clock(), hour);
    this.publish();
  }

  // -- Inside --------------------------------------------------------------

  private hasContent(): boolean {
    return !isBlank(this.body) || this.mood !== null;
  }

  private edited(): void {
    if (this.fallen) return;
    const now = this.clock();
    if (!this.entry) {
      if (!this.hasContent()) return;
      this.entry = {
        id: this.newId(now.ms),
        day: journalDay(now, this.dayStartHour),
        createdAt: toIsoWithOffset(now),
      };
    }
    this.lastEdit = { ms: now.ms, iso: toIsoWithOffset(now) };
    this.dirty = true;

    if (!this.inForeground || this.finished) {
      this.flush();
      return;
    }
    clearTimeout(this.saveSoon);
    this.saveSoon = setTimeout(() => this.flush(), SAVE_AFTER_MS);
    this.saveLatest ??= setTimeout(() => this.flush(), SAVE_AT_LEAST_EVERY_MS);
    this.publish();
  }

  private write(): void {
    const { entry, body, mood, lastEdit } = this;
    if (!entry) return;
    if (this.hasContent()) {
      const state = this.editingEarlier ? 'unchanged' : this.finished ? 'finished' : 'open';
      saveEntry(this.db, { ...entry, updatedAt: lastEdit.iso, body, mood }, state);
      this.stored = true;
    } else if (this.stored) {
      dropEntry(this.db, entry.id, lastEdit.iso);
    }
  }

  private reopenUnfinishedEntry(): void {
    const row = loadOpenEntry(this.db);
    if (!row) return;
    const lastEditMs = Date.parse(row.updatedAt);
    if (canContinue({ day: row.day, lastEditMs }, this.clock(), this.dayStartHour)) this.adopt(row);
  }

  private adopt(row: EntryRow): void {
    this.entry = { id: row.id, day: row.day, createdAt: row.createdAt };
    this.body = row.body;
    this.mood = toMood(row.mood);
    this.lastEdit = { ms: Date.parse(row.updatedAt), iso: row.updatedAt };
    this.stored = true;
  }

  /**
   * The journal can edit or delete the entry that is still open on this page.
   * Without this, typing here again would overwrite that with the older text.
   */
  private catchUp(): void {
    if (!this.entry || !this.stored) return;
    const row = loadEntry(this.db, this.entry.id);
    if (!row) {
      if (this.hasContent()) this.startBlankPage();
    } else if (row.body !== this.body || toMood(row.mood) !== this.mood) {
      this.adopt(row);
      this.page += 1;
    }
  }

  private startBlankPage(): void {
    this.entry = null;
    this.body = '';
    this.mood = null;
    this.stored = false;
    this.finished = false;
    this.page += 1;
    this.today = journalDay(this.clock(), this.dayStartHour);
  }

  private clearTimers(): void {
    clearTimeout(this.saveSoon);
    clearTimeout(this.saveLatest);
    this.saveSoon = undefined;
    this.saveLatest = undefined;
  }

  private takeSnapshot(): SessionSnapshot {
    return {
      page: this.page,
      day: this.entry?.day ?? this.today,
      startedAt: this.entry?.createdAt ?? null,
      mood: this.mood,
      hasContent: this.hasContent(),
      saveFailed: this.saveFailed,
      afterDone: this.afterDone,
    };
  }

  private publish(): void {
    const next = this.takeSnapshot();
    const keys = Object.keys(next) as (keyof SessionSnapshot)[];
    if (keys.every((key) => next[key] === this.snapshot[key])) return;
    this.snapshot = next;
    for (const listener of this.listeners) listener();
  }
}
