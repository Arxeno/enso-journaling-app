import { AndroidHaptics, performAndroidHapticsAsync } from 'expo-haptics';

/** A1: the one soft tap in the app. The phone's own touch-feedback setting still decides. */
export function softTap(): void {
  // The gentlest effect that every Android version Ensō runs on has.
  performAndroidHapticsAsync(AndroidHaptics.Context_Click).catch(() => {});
}
