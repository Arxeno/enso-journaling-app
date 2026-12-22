/** The local native module (modules/enso). Everything here is an extra: none of it may ever throw. */
import { requireOptionalNativeModule } from 'expo';
import { findNodeHandle, PermissionsAndroid, Platform, type TextInputInstance } from 'react-native';

interface EnsoModule {
  dryInk(viewTag: number, fresh: string, dry: string, millis: number): Promise<boolean>;
  spaceLines(viewTag: number, lineHeight: number): Promise<boolean>;
  woodTap(): Promise<void>;
  setReminder(minutes: number | null): Promise<void>;
  canNotify(): Promise<boolean>;
}

const native = requireOptionalNativeModule<EnsoModule>('Enso');

/** "Ink that dries": freshly typed words settle from one colour to the other. 0 ms means not at all. */
export function dryInk(input: TextInputInstance, fresh: string, dry: string, millis: number): void {
  const tag = findNodeHandle(input);
  if (tag != null) native?.dryInk(tag, fresh, dry, millis).catch(() => {});
}

/** The line height of an input that started empty. React Native gives one only to text it was given itself. */
export function spaceLines(input: TextInputInstance, lineHeight: number): void {
  const tag = findNodeHandle(input);
  if (tag != null) native?.spaceLines(tag, lineHeight).catch(() => {});
}

export function woodTap(): void {
  native?.woodTap().catch(() => {});
}

/** Minutes past midnight, or null for no reminder. */
export function setReminder(minutes: number | null): void {
  native?.setReminder(minutes).catch(() => {});
}

/** Asks Android's permission if it hasn't been given. False if the owner or the phone says no. */
export async function mayNotify(): Promise<boolean> {
  if (!native) return false;
  try {
    // Before Android 13 there is nothing to ask, only a switch in the phone's settings.
    if (Number(Platform.Version) >= 33) await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS!);
    return await native.canNotify();
  } catch {
    return false;
  }
}
