/**
 * What an archive holds: every entry, fallen leaves included, and the settings
 * that belong to the owner rather than to one phone. JSON, so it stays readable.
 */
import { toMood, type Mood } from '@/journal/mood';
import { isValidSetting, type SettingKey, type Settings } from '@/settings/definitions';

import { ArchiveError } from './container';

const FORMAT = 1;

/**
 * Never the lock, which a new phone must set up for itself, nor what this phone has
 * already shown or is in the middle of writing.
 */
export const ARCHIVED_SETTINGS = [
  'theme',
  'textSize',
  'haptics',
  'sound',
  'dayStartHour',
  'exportMood',
  'exportTags',
  'exportEmptyDays',
  'exportPrompt',
  'exportCustomPrompt',
] as const satisfies readonly SettingKey[];

/** Tags and word counts are left out: they come from the text. */
export interface ArchivedEntry {
  id: string;
  day: string;
  createdAt: string;
  updatedAt: string;
  body: string;
  mood: Mood | null;
  deletedAt: string | null;
}

export interface ArchiveContents {
  madeAt: string;
  entries: ArchivedEntry[];
  settings: Partial<Settings>;
}

export function encodeContents(contents: ArchiveContents): Uint8Array {
  return new TextEncoder().encode(JSON.stringify({ format: FORMAT, ...contents }));
}

/** Throws ArchiveError unless every entry is sound: half a journal must not pass for a whole one. */
export function decodeContents(bytes: Uint8Array): ArchiveContents {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ArchiveError('damaged');
  }
  if (!isRecord(value) || typeof value.format !== 'number') throw new ArchiveError('damaged');
  if (value.format > FORMAT) throw new ArchiveError('too-new');
  const { madeAt, entries, settings } = value;
  if (!isTime(madeAt) || !Array.isArray(entries) || !entries.every(isEntry)) throw new ArchiveError('damaged');
  if (new Set(entries.map((entry) => entry.id)).size !== entries.length) throw new ArchiveError('damaged');
  return { madeAt, entries: entries.map(pickFields), settings: soundSettings(settings) };
}

/** Settings can be done without, so a bad one is only skipped. */
function soundSettings(value: unknown): Partial<Settings> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(ARCHIVED_SETTINGS.filter((key) => isValidSetting(key, value[key])).map((key) => [key, value[key]]));
}

const pickFields = ({ id, day, createdAt, updatedAt, body, mood, deletedAt }: ArchivedEntry): ArchivedEntry => ({
  id,
  day,
  createdAt,
  updatedAt,
  body,
  mood,
  deletedAt,
});

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/;
const isTime = (v: unknown): v is string => typeof v === 'string' && TIME.test(v) && !Number.isNaN(Date.parse(v));

function isDay(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) return false;
  const date = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === v;
}

const isMood = (v: unknown): v is Mood | null => v === null || (typeof v === 'number' && toMood(v) !== null);

const isEntry = (v: unknown): v is ArchivedEntry =>
  isRecord(v) &&
  typeof v.id === 'string' &&
  v.id !== '' &&
  isDay(v.day) &&
  isTime(v.createdAt) &&
  isTime(v.updatedAt) &&
  typeof v.body === 'string' &&
  isMood(v.mood) &&
  (v.deletedAt === null || isTime(v.deletedAt));
