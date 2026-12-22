import { getRandomBytes } from 'expo-crypto';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import type { EntrySession } from '@/journal/EntrySession';
import { uuidV7 } from '@/journal/uuid';

export const newEntryId = (ms: number) => uuidV7(ms, getRandomBytes(10));

/** Ties a writing session to the app's comings and goings, so nothing is left unsaved. */
export function useSessionLifecycle(session: EntrySession): void {
  useEffect(() => {
    const change = AppState.addEventListener('change', (state) => {
      if (state === 'active') session.resume();
      else session.pause();
    });
    // The window lost focus (recent apps, the notification shade) but may still be visible.
    const blur = AppState.addEventListener('blur', () => session.flush());
    return () => {
      change.remove();
      blur.remove();
      session.flush();
    };
  }, [session]);
}
