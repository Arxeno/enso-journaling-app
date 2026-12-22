import { getRandomBytes } from 'expo-crypto';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useDb } from '@/db/DatabaseContext';
import { EntrySession } from '@/journal/EntrySession';
import { systemClock } from '@/journal/time';
import { uuidV7 } from '@/journal/uuid';
import { useSettings } from '@/settings/SettingsProvider';

/** The entry being written, tied to the app's comings and goings. */
export function useEntrySession(): EntrySession {
  const db = useDb();
  const { dayStartHour } = useSettings().settings;
  const [session] = useState(
    () =>
      new EntrySession({
        db,
        clock: systemClock,
        newId: (ms) => uuidV7(ms, getRandomBytes(10)),
        dayStartHour,
      }),
  );

  useEffect(() => session.setDayStartHour(dayStartHour), [session, dayStartHour]);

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

  return session;
}
