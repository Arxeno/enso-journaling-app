import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/**
 * Reads from the journal for a screen, again whenever the screen comes back into
 * view (another one may have changed something) or `load` changes. Pass a stable
 * `load`. Also returns a function to read again after a change made here.
 */
export function useLoaded<T extends object>(load: () => T): [T, () => void] {
  const [value, setValue] = useState(load);
  const reload = useCallback(() => setValue(load()), [load]);
  useFocusEffect(reload);
  return [value, reload];
}
