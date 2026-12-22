/**
 * Every setting Ensō stores, with its default and a validator.
 * Values live in the `settings` table as JSON text. Anything unreadable falls
 * back to its default rather than breaking the app.
 */
import { PROMPT_CHOICES, type PromptChoice } from '@/export/prompts';
import type { TextSize, ThemePreference } from '@/theme/tokens';

export interface Settings {
  /** A1: Washi, Sumi or follow the system. */
  theme: ThemePreference;
  /** A1: writing text size. */
  textSize: TextSize;
  /** A1: one soft haptic when an entry closes. */
  haptics: boolean;
  /** A1: optional wooden-block tap. */
  sound: boolean;
  /** W6: hour (0–5) at which a new day starts. 0 is midnight. */
  dayStartHour: number;
  /** S1: app lock on or off. The PIN itself lives in secure storage, never here. */
  lockEnabled: boolean;
  /** S1: seconds in the background before the lock engages. */
  lockAfterSeconds: number;
  /** S1: fingerprint or face opens the lock, as well as the PIN. */
  lockBiometrics: boolean;
  /** Dev builds only: lets the interface be photographed. The real app ignores it. */
  devScreenshots: boolean;
  /** R1: one reminder a day. Off unless asked for; Android has to allow it too. */
  reminderEnabled: boolean;
  /** R1: when, in minutes past midnight. */
  reminderMinutes: number;
  /** First-launch onboarding has been completed or skipped. */
  onboarded: boolean;
  /** The one-time "this file leaves Ensō unencrypted" note has been shown. */
  exportNoticeSeen: boolean;
  /** E4: the last export's choices, so the next one starts from them. */
  exportMood: boolean;
  exportTags: boolean;
  exportEmptyDays: boolean;
  exportPrompt: PromptChoice;
  /** E4: the owner's own words to the AI. */
  exportCustomPrompt: string;
}

export type SettingKey = keyof Settings;

export const DAY_START_HOURS = [0, 1, 2, 3, 4, 5] as const;
export const LOCK_AFTER_CHOICES = [0, 60, 300, 900] as const;

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  theme: 'system',
  textSize: 'medium',
  haptics: true,
  sound: false,
  dayStartHour: 0,
  lockEnabled: false,
  lockAfterSeconds: 60,
  lockBiometrics: true,
  devScreenshots: false,
  reminderEnabled: false,
  reminderMinutes: 21 * 60,
  onboarded: false,
  exportNoticeSeen: false,
  exportMood: true,
  exportTags: true,
  exportEmptyDays: false,
  exportPrompt: 'reflect',
  exportCustomPrompt: '',
});

const oneOf =
  <T>(choices: readonly T[]) =>
  (v: unknown): v is T =>
    choices.includes(v as T);
const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';
const isString = (v: unknown): v is string => typeof v === 'string';

const validators: { [K in SettingKey]: (v: unknown) => v is Settings[K] } = {
  theme: oneOf<ThemePreference>(['washi', 'sumi', 'system']),
  textSize: oneOf<TextSize>(['small', 'medium', 'large']),
  haptics: isBoolean,
  sound: isBoolean,
  dayStartHour: oneOf<number>(DAY_START_HOURS),
  lockEnabled: isBoolean,
  lockAfterSeconds: oneOf<number>(LOCK_AFTER_CHOICES),
  lockBiometrics: isBoolean,
  devScreenshots: isBoolean,
  reminderEnabled: isBoolean,
  reminderMinutes: (v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 24 * 60,
  onboarded: isBoolean,
  exportNoticeSeen: isBoolean,
  exportMood: isBoolean,
  exportTags: isBoolean,
  exportEmptyDays: isBoolean,
  exportPrompt: oneOf<PromptChoice>(PROMPT_CHOICES.map((choice) => choice.value)),
  exportCustomPrompt: isString,
};

export function isSettingKey(key: string): key is SettingKey {
  return Object.prototype.hasOwnProperty.call(validators, key);
}

export function isValidSetting<K extends SettingKey>(key: K, value: unknown): value is Settings[K] {
  return validators[key](value);
}

/** Builds the full settings object from stored rows; unknown keys and bad values are ignored. */
export function parseSettings(rows: readonly { key: string; value: string }[]): Settings {
  const result: Settings = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    if (!isSettingKey(key)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      continue;
    }
    if (isValidSetting(key, parsed)) {
      (result as Record<SettingKey, unknown>)[key] = parsed;
    }
  }
  return result;
}

export function serializeSetting<K extends SettingKey>(key: K, value: Settings[K]): string {
  if (!isValidSetting(key, value)) {
    throw new Error(`invalid value for setting ${key}: ${String(value)}`);
  }
  return JSON.stringify(value);
}
